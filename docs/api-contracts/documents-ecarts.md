# Écarts entre le contrat `documents.md` et le backend (SCRUM-20, SCRUM-22)

| Sujet | Backend | Raison |
|---|---|---|
| Enseignant hors de ses classes | `404` (contrat : `403`) | Règle commune : ne pas révéler qu'un élève ou une classe existe |
| Aperçu | `preview=true` ajouté au bulletin | Demandé par la mission B5a ; sans ce paramètre, le `409` du contrat est conservé |
| Export par un enseignant (« à valider ») | Permis pour ses classes ; il ne voit que ses propres exports | Il peut déjà télécharger ces bulletins un par un. **À confirmer par l'école** |
| Export expiré | `404` après 24 h ; `expires_at` ajouté à la réponse | Durée fixée par la mission |
| Export déjà en cours | Le même `job_id` est renvoyé | Deux clics ne créent pas deux archives |

## Ajouts
- `/api/school-settings/images/` : logo, cachet et signature.
- En-tête `Content-Disposition` lisible par l'interface (CORS).

## À faire côté frontend au moment du branchement
- Prévoir le cas d'un export qui reste `PENDING`.
- Écran d'envoi du logo, du cachet et de la signature ; l'interface n'en a pas encore.
- Télécharger avec le jeton (`Blob`) : un lien direct ne l'envoie pas.
