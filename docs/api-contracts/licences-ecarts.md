# Écarts entre le contrat `licences.md` et le backend (SCRUM-47)

Aucun écart.

- Les trois licences de départ (Starter, Standard, Premium) sont créées par la migration `platform.0002`.
- La liste des modules est dans `backend/apps/platform/modules.py` ; un test la compare à `frontend/src/config/modules.ts`.
