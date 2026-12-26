# Performance du backend

## 1. En bref

| Objectif | Résultat |
|---|---|
| Listes en moins de 500 ms (95e centile) | **Atteint à 100 utilisateurs** : 130 ms pour les élèves, 220 ms toutes routes confondues |
| Pages en moins de 2 s | **Atteint côté serveur à 100 utilisateurs** ; l'affichage reste à mesurer avec le frontend |
| 200 utilisateurs en même temps par école, sans dégradation | **Non démontré.** Aucun échec, mais la machine d'essai sature : 3,6 s au 95e centile |

La machine d'essai est un portable de 2015 à 2 cœurs, qui faisait tourner en même temps l'API, PostgreSQL, le générateur de charge et le bureau. Elle plafonne vers 30 requêtes par seconde. **L'essai à 200 est à refaire sur le serveur définitif avant de promettre ce chiffre** (§ 5).

## 2. Conditions

- **Données** : une école de 600 élèves, 15 classes, 300 matières, 72 000 notes, 1 800 paiements, 60 comptes parents (`seed_load_data`).
- **Machine** : Intel i5-6300U (2 cœurs, 4 fils), 3,7 Go de mémoire dont une partie déjà en swap.
- **API** : gunicorn avec les réglages de production ; PostgreSQL local, `fsync` actif, Row-Level Security non activée.
- **Utilisateurs simulés** (`backend/tests/load/locustfile.py`) : 65 % de parents, 25 % d'enseignants, 5 % de caisse, 5 % de direction. Chacun attend 3 à 9 s entre deux actions. Les bulletins PDF, l'enregistrement de notes et les paiements sont compris.
- **Mesure** : arrivée progressive (2,5 connexions par seconde), compteurs remis à zéro une fois tout le monde présent, puis environ une minute.
- Limites de débit neutralisées pour l'essai seulement : tous les utilisateurs simulés ont la même adresse.

## 3. Résultats

Temps de réponse en ms, toutes routes confondues.

| Utilisateurs | gunicorn | Médiane | 95 % | 99 % | Requêtes/s | Échecs |
|---|---|---|---|---|---|---|
| 200 | **avant** : 1 processus, 1 requête à la fois | 5 200 | 9 100 | 9 400 | 19 | 0 |
| 200 | 3 processus × 4 fils | 820 | 3 600 | 4 500 | 32 | 0 |
| 150 | 3 processus × 4 fils | 120 | 920 | 2 200 | 28 | 0 |
| 100 | 3 processus × 4 fils | 51 | 220 | 510 | 19 | 0 |

Détail à 100 utilisateurs :

| Action | Médiane | 95 % |
|---|---|---|
| Élèves : liste | 48 | 130 |
| Grille : lecture | 80 | 220 |
| Grille : enregistrement | 150 | 870 |
| Paiement | 87 | 180 |
| Tableau de bord direction | 190 | 490 |
| Tableau de bord enseignant | 58 | 140 |
| Parent : résultats | 33 | 110 |
| Bulletin PDF (3 appels seulement) | 69 | 71 |

L'enregistrement d'une grille est le seul cas au-dessus de 500 ms au 95e centile : c'est une écriture, qui recalcule les moyennes de la classe.

## 4. Goulots d'étranglement

| Constat | Suite donnée |
|---|---|
| gunicorn sans réglage : une requête à la fois **pour toutes les écoles** | Corrigé : `backend/gunicorn.conf.py` |
| Liste des notes publiées : 2,7 s avec 72 000 notes | Corrigé : une jointure au lieu d'une sous-requête par ligne, environ 0,3 s |
| Tableau de bord de la direction : parcourait toutes les notes de l'année | Corrigé : seules les séquences encore ouvertes sont lues |
| **Connexion : 150 à 200 ms de calcul**, volontaires (Argon2 protège les mots de passe) | Gardé. Un cœur traite 5 à 6 connexions par seconde : 200 personnes qui se connectent en dix secondes attendent 10 à 20 s. Seuls des cœurs en plus y changent quelque chose |
| Export CSV des impayés : 0,75 s et 102 requêtes SQL | Gardé : il avance classe par classe pour ne pas remplir la mémoire ; le nombre suit celui des classes, pas des élèves |
| Compteur de débit : 4 à 6 petites requêtes SQL par appel | Gardé : environ 2 ms. Un cache Redis les supprimerait si le trafic grandit |

**Requêtes SQL** : 42 routes de lecture mesurées, aucune ne grandit avec le nombre d'élèves. `tests/test_acceptance.py::test_main_pages_do_not_grow_queries` fixe un plafond pour les 16 pages principales, les tests de chaque module pour les autres.

**Index** : aucun ajout, donc aucune migration. `EXPLAIN ANALYZE` sur les 10 lectures principales ne montre que deux sortes de parcours complets : des tables de quelques centaines de lignes (1 à 2 ms), et la synthèse des notes de toute l'école, qui a réellement besoin de toutes les notes. Un filtre par classe ou par séquence utilise les index existants.

## 5. Refaire la mesure

Jamais sur une base réelle : `seed_load_data` refuse de démarrer si `DEBUG` vaut `False`, et le scénario enregistre de vrais paiements.

```sh
cd backend && pip install -r requirements/load.txt
export SEED_USER_PASSWORD=...
DEBUG=True python manage.py seed_load_data            # --reset pour tout retirer
DJANGO_SETTINGS_MODULE=tests.load.settings gunicorn config.wsgi --bind 127.0.0.1:8099
locust -f tests/load/locustfile.py --headless -u 200 -r 2.5 -t 5m --reset-stats --host http://127.0.0.1:8099
```

Sur le serveur : lancer `locust` depuis **une autre machine**, avec `WEB_CONCURRENCY` égal au nombre de cœurs plus un. D'après ces mesures, prévoir **au moins 4 vrais cœurs** pour 200 utilisateurs actifs ; c'est une estimation, pas un résultat.
