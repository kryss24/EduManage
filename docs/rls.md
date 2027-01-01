# Row-Level Security : seconde barrière entre écoles

L'application filtre déjà chaque requête par école (`TenantScopedViewSetMixin`). Si un développeur oublie ce filtre, **PostgreSQL** ne renvoie quand même que les lignes de l'école de la requête.

**État** : les politiques sont créées par la migration `core.0003` et étendues à plusieurs écoles par `core.0004`. Elles ne protègent réellement qu'après l'[activation](#activer-en-production).

## Fonctionnement

1. Chaque table d'école porte la politique `tenant_isolation` : `school_id` doit être dans `app.current_school_id`, qui contient **une école, ou celles d'un même parent** séparées par des virgules (`activate_schools`). Sans cette valeur, **aucune ligne** n'est visible ni modifiable.
2. `TenantIsolationMiddleware` ouvre une transaction par requête. L'authentification y pose l'école **du compte relu en base** (toutes les écoles acceptées d'un parent ; seulement celles du rôle ouvert ; une seule pour la direction, l'enseignant et la caisse, que `get_request_school` remplace par celle de `X-School-Id` après avoir vérifié qu'elle est la sienne), jamais une valeur envoyée par le client.
3. La valeur est locale à la transaction : elle disparaît avec elle, même après une erreur. Une connexion réutilisée repart sans contexte.
4. Un super administrateur ne voit rien tant que `get_request_school` n'a pas vérifié et audité l'école de `X-School-Id`.

Une réponse 5xx annule toute la transaction. Un refus 4xx garde ce qui a déjà été écrit (audit, par exemple), comme avant.

### Accès au-delà d'une école

`admin_context(AdminReason.X)` et `activate_admin` (`apps/core/rls.py`) sont les **seules** portes. Les motifs forment une liste fermée : connexion, unicité des e-mails, liens d'accès, mot de passe et profil d'un compte, accès d'un compte à plusieurs écoles, gestion des écoles, file d'attente, maintenance. Les motifs non routiniers sont écrits dans le journal `security` (`rls_admin_context`).

### Hors requête HTTP

Aucun contexte n'existe dans un `on_commit`, un fil, une commande ou le worker. Entourer le code de `school_context(school_id)`. Dans un traitement long, ouvrir un contexte par étape : c'est une transaction, donc rien n'est enregistré avant sa fin.

### Ce que la RLS ne protège pas

- Une exécution de **SQL arbitraire** par l'application : elle pourrait changer `app.current_school_id`. La RLS protège d'un filtre oublié, pas d'une injection SQL (évitée par l'ORM, sans SQL brut métier).
- La visibilité **à l'intérieur** d'une école (enseignant, parent, caissier) : elle reste dans le code.

## Inventaire

**68 tables protégées** : toutes celles des `TenantModel`, plus quatre cas particuliers.

| Table | Règle |
|---|---|
| `accounts_user` | Son école. Les comptes sans école (super administrateurs) sont lisibles, car leur nom apparaît comme auteur, mais jamais modifiables. Une école lit aussi, sans pouvoir les modifier, les comptes qui lui sont reliés (`linked_accounts`). La connexion cherche l'adresse dans un contexte administratif, le temps de cette lecture. |
| `tenants_school` | Sa propre ligne (`id`) |
| `core_auditlog` | Son école. Une trace sans école peut être ajoutée, pas relue. Le rôle applicatif ne peut ni modifier ni supprimer une trace. |
| `core_idempotencyrecord` | Son école |

**Exclusions** (liste tenue dans `EXEMPT_TABLES`, `apps/core/rls_policies.py`) : aucune ne contient de colonne `school_id`, ce qu'un test vérifie.

| Tables | Raison |
|---|---|
| `token_blacklist_*` | Lues avant de connaître l'école. Aucune route ne les expose. |
| `axes_*` | Compteurs de tentatives de connexion, y compris sur des comptes inconnus |
| `auth_*`, `accounts_user_groups`, `accounts_user_user_permissions`, `django_content_type` | Référentiels de Django, sans donnée d'école |
| `platform_licence*`, `platform_publisher` | Données d'EduManage, sans école |
| `consents_termsacceptance` | Version acceptée par un compte, pour toutes ses écoles. Le parent ne lit que la sienne. |
| `alerts_pushdevice` | Téléphones d'un compte, pour toutes ses écoles. Le parent ne lit que les siens, sans l'adresse d'envoi. |
| `django_session`, `django_admin_log` | Administration Django, absente en production |
| `django_cache`, `django_migrations` | Techniques, hors modèles. Le cache contient des compteurs de débit. |

## Nouvelle table

Dans la migration qui la crée :

```python
from apps.core.rls_policies import isolate_table

operations = [migrations.CreateModel(...), isolate_table("app_table")]
```

Un oubli fait échouer `test_no_table_is_forgotten`.

## Rôles et variables

| | Propriétaire | Application |
|---|---|---|
| Rôle | celui qui a créé les tables (`POSTGRES_USER`) | `edumanage_app` |
| Variable | `DATABASE_MIGRATE_URL` | `DATABASE_URL` |
| Utilisé par | `migrate`, `createcachetable`, `seed_demo_data` | API, worker, cron, `bootstrap_superadmin` |
| Droits | tous | lire et écrire des lignes |

- `DATABASE_MIGRATE_URL` est optionnelle : sans elle, tout passe par `DATABASE_URL`.
- `RLS_ENFORCED` (faux par défaut) : à faux, l'application demande explicitement à tout voir et se comporte comme avant.
- Le cache a sa propre connexion quand `RLS_ENFORCED` est vrai. Dans la transaction de la requête, une erreur effacerait une tentative du compteur anti-force brute. **Prévoir deux connexions PostgreSQL par requête simultanée.**

## Activer en production

À faire d'abord sur une copie de la base. Sauvegarder avant.

1. Déployer cette version **sans** changer de variable. Les migrations créent les politiques ; rien ne change à l'usage.
2. Créer le rôle, avec le propriétaire :
   ```sh
   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f docs/rls/roles.sql
   psql "$DATABASE_URL" -c '\password edumanage_app'
   ```
3. Mettre l'ancienne valeur de `DATABASE_URL` dans `DATABASE_MIGRATE_URL`, puis pointer `DATABASE_URL` vers `edumanage_app`. Redémarrer et vérifier que tout marche.
4. Passer `RLS_ENFORCED=True` pour **tous** les services (API, worker) et redémarrer.
5. Vérifier : `python manage.py check_rls` répond « Isolation active ». Il échoue si le rôle est super-utilisateur, propriétaire ou `BYPASSRLS`, ou si une table n'est pas protégée.

### Retour arrière

Remettre `RLS_ENFORCED=False` et redémarrer suffit : aucune migration à défaire. Si le problème vient des droits du rôle, remettre aussi l'ancienne `DATABASE_URL`.

## Changements de déploiement à demander

- [ ] Exécuter `docs/rls/roles.sql` une fois, puis définir le mot de passe du rôle.
- [ ] Secrets : `DATABASE_MIGRATE_URL` (nouveau), `DATABASE_URL` (nouvelle valeur), `RLS_ENFORCED=True`.
- [ ] Transmettre ces variables à l'API et au worker ; lancer `migrate` et `createcachetable` par `manage.py`, qui choisit le bon rôle.
- [ ] `max_connections` : au moins deux connexions par fil de gunicorn, plus le worker.
- [ ] Sauvegardes : garder `pg_dump` avec un super-utilisateur ou un rôle `BYPASSRLS`. Avec un simple propriétaire, `FORCE` le ferait échouer.
- [ ] Ne pas utiliser l'administration Django (développement) avec `RLS_ENFORCED=True` : elle n'a pas de contexte et n'affiche rien.

## Performances

Mesure locale : 33 écoles, 18 195 élèves, médiane de 12 à 25 appels, même serveur gunicorn.

| Route | Sans | Avec |
|---|---|---|
| `GET /api/students/` | 71 à 77 ms | 80 à 81 ms |
| `GET /api/teachers/` | 42 à 43 ms | 53 à 54 ms |
| `GET /api/payments/` | 51 à 52 ms | 54 à 57 ms |

- Surcoût fixe de **2 à 12 ms** par requête, qui ne grandit pas avec les données : transaction, contexte et seconde connexion.
- `EXPLAIN` : l'index sur `school_id` sert toujours. Chaque table protégée en a déjà un, aucun ajout n'était nécessaire.
- Seule une requête **sans filtre d'école** parcourt toute la table : le filtre applicatif reste obligatoire.

## Tests

- `tests/rls/` : preuves SQL avec le rôle restreint créé par `roles.sql`, filtre oublié, connexions réutilisées, commandes.
- Job CI `backend-rls` : la suite complète avec `RLS_ENFORCED=true`. Chaque requête HTTP y passe par le rôle restreint ; les services appelés directement par un test, non.
