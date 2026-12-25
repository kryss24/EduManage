# Fabrication des PDF

Code : `backend/apps/reports/pdf/` (mise en page, sans accès à la base) et `apps/reports/documents.py` (contenu lu en base).

## Choix de la bibliothèque

Même tableau de 20 matières, mêmes polices, même machine (portable sur batterie) :

| | ReportLab 5.2 | fpdf2 2.9 |
|---|---|---|
| Ajout au serveur, Pillow déjà présent | environ 7 Mo | environ 31 Mo (dont `fontTools`, 29 Mo) |
| Chargement | 0,75 s, polices comprises | 3,9 s |
| Un bulletin | 20 ms | 182 ms |

**ReportLab** est retenu : plus léger, neuf fois plus rapide, et il gère seul les tableaux sur plusieurs pages. Il ne demande aucun paquet système ni navigateur.

## Mesures

| | Avant | Après |
|---|---|---|
| Image de production, compressée (ce qui est téléchargé) | 75,2 Mo | 79,3 Mo |
| Image de production, sur le disque | 327 Mo | 342 Mo |

Le budget de 200 Mo est respecté pour la taille compressée. **Sur le disque, l'image le dépassait déjà avant ce travail.**

Mise en page complète, sur la même machine : bulletin de 20 matières, 0,27 s la première fois puis 0,16 s (limite : 5 s) ; reçu, 0,08 s (limite : 1 s). Export réel de 15 bulletins : 2,1 s. Un test vérifie que 60 bulletins demandent moins de 80 Mo de mémoire en plus.

## Règles à suivre

- Tout texte passe par `markup` ou `handwritten` avant d'entrer dans un `Paragraph` : ReportLab y interprète des balises, dont une qui lit des fichiers.
- `invariant=1` : les mêmes données donnent les mêmes octets. La date de création inscrite dans le fichier est donc fixe.
- Un reçu tient toujours sur une page A5 : son contenu est réduit au besoin.
- Une image posée sur du texte (`over_text`) voit son fond blanc devenir transparent.

## Polices

Noto Sans, et Playwrite pour les textes « manuscrits », comme à l'écran. Licence libre OFL (`fonts/OFL.txt`). Les fichiers sont réduits aux alphabets latins, dont les lettres des langues camerounaises (ɛ, ɔ, ŋ, ɓ, ɗ, ə…). Playwrite n'a pas toutes ces lettres : le texte passe alors en Noto Sans.

**Limite** : les autres écritures (arabe, chinois) et les émojis s'affichent comme des cases vides.
