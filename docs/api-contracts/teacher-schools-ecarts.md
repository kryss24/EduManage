# Écarts entre le contrat `teacher-schools.md` et le backend (SCRUM-39)

**Le backend n'est pas encore écrit.** Les écrans sont livrés avec des données simulées ; ce fichier sera à revoir avec la partie backend du ticket.

| Sujet | Backend | Raison |
|---|---|---|
| `/api/teacher/schools/` | Route absente | Backend de SCRUM-39 à faire |
| `/api/teacher/school-requests/{id}/accept/`, `/api/teacher/school-requests/{id}/refuse/` | Routes absentes | Idem |
| `results[].city`, `results[].classrooms`, `results[].currency`, `results[].timezone` | Champs absents | Idem. Le rapport compare l'exemple au schéma le plus proche, celui des écoles du parent |
