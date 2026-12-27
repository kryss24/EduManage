# Écarts entre le contrat `teacher-schools.md` et le backend (SCRUM-39)

**Aucun écart de routes ni de champs.** Une précision :

| Sujet | Backend | Raison |
|---|---|---|
| Connexion | `school` désigne la première école accessible, `null` s'il n'y en a aucune | Même réponse que pour un parent ; l'écran choisit ensuite avec `GET /api/teacher/schools/` |
