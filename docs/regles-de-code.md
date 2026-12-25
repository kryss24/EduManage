# Règles de code : taille maximale

But : que chaque fichier se lise d'une traite et ne fasse qu'une chose.

## Limites

| | Fichier | Classe | Fonction | Vérifié par |
|---|---|---|---|---|
| Backend (Python) | 300 | 150 | 60 | `backend/tests/test_code_size.py`, lancé par `pytest` |
| Tests backend | 300 | 150 | 100 | idem |
| Frontend (TypeScript) | 300 | sans objet | 200 | ESLint, lancé par `npm run lint` |
| Tests frontend | 300 | sans objet | libre | idem |

En React, un composant est une fonction : c'est lui qui joue le rôle de la classe,
d'où la limite de 200 lignes.

## Comment on compte

- Les lignes vides et les commentaires ne comptent pas (ni les docstrings en Python).
  Documenter son code ne pénalise donc jamais.
- Le code généré est exclu : migrations Django et `frontend/src/api/generated/`.

## Quand la limite est atteinte

On découpe par responsabilité. On ne relève pas la limite, on ne désactive pas la
règle, et on ne coupe pas un fichier au hasard en `partie1` / `partie2`.

**Backend**

- Un domaine par fichier : `models/`, `services/`, `serializers/` et `views/` sont des
  dossiers ; leur `__init__.py` réexporte les noms publics.
- Une vérification ou une étape qui porte un nom devient une petite fonction.

**Frontend**

- Un bloc d'affichage autonome (filtres, tableau, fenêtre) devient un composant dans
  son propre fichier, à côté de la page : `ClassroomsPage` → `ClassroomsFilters`,
  `ClassroomFormModal`…
- L'état d'un formulaire et ses actions deviennent un hook : `useClassroomForm`.
- Au-delà d'une dizaine de propriétés, on transmet l'objet du hook (`form`, `filters`)
  plutôt que chaque valeur.
- Un hook ne donne pas ses `ref` aux composants : il expose une fonction nommée
  (`forgetKey`, `registerInput`).

## Vérifier avant de pousser

```bash
cd frontend && npm run lint
cd backend && pytest tests/test_code_size.py
```
