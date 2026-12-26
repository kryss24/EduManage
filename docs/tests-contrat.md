# Schéma OpenAPI et tests de contrat

Trois contrôles empêchent l'API, sa documentation et les contrats du frontend de s'éloigner sans qu'on le voie.

| Contrôle | Où | Bloquant |
|---|---|---|
| [`openapi.yaml`](openapi.yaml) décrit toutes les routes, sans avertissement, et est à jour | `tests/core/test_openapi.py` | Oui |
| Aucun écart inexpliqué avec `api-contracts/*.md` ([rapport](api-contracts/rapport-alignement.md)) | `tests/core/test_contract_alignment.py` | Oui |
| Rien d'une autre école, liste par liste et identifiant par identifiant | `tests/contract/test_isolation.py` | Oui |
| Requêtes générées sur chaque route, pour chaque rôle | `tests/contract/test_contract.py`, job `backend-contract` | **Pas encore** |

## Après une modification de l'API

```sh
cd backend
python manage.py spectacular --file ../docs/openapi.yaml   # puis relire la différence
python manage.py compare_contracts                         # rapport d'alignement
python manage.py export_routes                             # si une route ou un droit change
```

La différence sur `openapi.yaml` montre ce que le frontend verra changer : un champ retiré ou devenu facultatif se discute avant la fusion. Avec Docker, ces commandes ont besoin du dossier `docs` : ajouter `-v ./docs:/docs`.

Un écart voulu avec un contrat s'explique dans `api-contracts/<module>-ecarts.md`, en citant le champ ou la route.

## Décrire une vue

- Les réponses 400, 401, 403, 404, 409, 415 et 429, ainsi que l'en-tête `X-School-Id`, sont ajoutés automatiquement (`apps/core/openapi.py`). Ne décrire que la réponse normale, et une erreur seulement si son sens est particulier.
- Une action `list` qui renvoie un objet, et non un tableau, doit utiliser `forced_singular_serializer`.
- Un champ absent pour certains rôles se déclare dans `ROLE_DEPENDENT_FIELDS`.

## Requêtes générées (Schemathesis)

```sh
pytest -m contract --no-cov tests/contract                              # tout, plusieurs minutes
pytest -m contract --no-cov tests/contract -k "payments and CASHIER"    # une partie
```

- Deux écoles de démonstration, un vrai compte connecté pour chaque rôle. Les identifiants envoyés existent, et l'un d'eux appartient à l'autre école.
- Chaque route reçoit 12 requêtes valides et 12 malformées par rôle autorisé, 2 par rôle refusé. Le germe est fixe. Les identifiants changent à chaque exécution, pas l'ordre des essais.
- Chaque requête est annulée ensuite.
- Vérifié à chaque réponse : pas d'erreur 500, code et format documentés, contenu conforme au schéma, aucun détail technique, aucun identifiant de l'autre école, refus des rôles non autorisés.
- **Non vérifié** : qu'une requête malformée est toujours refusée. L'API ignore les champs inconnus et convertit `"12"` en `12`, ce que l'outil signalerait à tort.

**Échecs connus** : à inscrire avec leur raison dans `tests/contract/known_failures.py`. Un échec corrigé mais encore inscrit fait échouer le test. La liste est vide.

**Rendre le job bloquant** : après deux semaines sans faux échec, retirer `continue-on-error` du job `backend-contract`.

## Types du frontend

`openapi.yaml` peut servir de source à `npm run api:types`, sans démarrer Docker : `openapi-typescript ../docs/openapi.yaml -o src/api/generated/schema.ts`. Le frontend n'a pas été modifié ; ce sera fait avec le prompt T.
