# Écarts : licences

Le contrat `licences.md` a été écrit avant le backend (SCRUM-43). Ces routes **n'existent pas encore dans l'API** ; le frontend les simule :

- `GET` et `POST /api/licences/`
- `PATCH` et `DELETE /api/licences/{id}/`

Le rapport compare l'exemple à `LinkedSchool`, le schéma le plus proche, d'où trois champs signalés absents : `modules`, `includes` et `updated_at`.

À retirer d'ici quand la PR backend les ajoutera.
