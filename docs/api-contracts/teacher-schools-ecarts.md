# Écarts entre le contrat `teacher-schools.md` et le backend (SCRUM-39)

**Aucun écart de routes ni de champs.** Deux précisions :

| Sujet | Backend | Raison |
|---|---|---|
| Connexion | `school` désigne la première école accessible, `null` s'il n'y en a aucune | Même réponse que pour un parent ; l'écran choisit ensuite avec `GET /api/teacher/schools/` |
| Adresse d'un compte d'un autre rôle | `POST /api/teachers/` répond « déjà utilisée », comme avant | Un compte n'a qu'un rôle : un parent qui enseigne a besoin d'une seconde adresse |
