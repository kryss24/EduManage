# Écarts entre le contrat `school-settings.md` et le backend (SCRUM-33)

| Sujet | Backend | Raison |
|---|---|---|
| Barème | 10 lignes au maximum ; `min` à deux décimales au plus | Le contrat ne fixait pas de limite ; l'interface s'arrête déjà à 10 |
| `pass_threshold` | Deux décimales au plus | Même précision que les notes |
| `phone` | 8 à 15 caractères (chiffres et espaces, « + » facultatif) | Même règle que les autres téléphones ; le contrat disait 20 caractères au plus |
| E-mail dans l'audit | Masqué (`c*****t@ecole.cm`) | Règle générale du journal d'audit |
| `updated_at` d'une école jamais réglée | Date de création de l'école | Le contrat attend toujours une date |
| `POST /api/parent/support-messages/` | Remplacé par `POST /api/parent/support-requests/`, qui renvoie bien `403` si `parents_can_write` vaut `false` | Demandes suivies jusqu'à l'accord des deux parties ([`support-requests.md`](support-requests.md)) |

## Reste à livrer
Les effets des réglages et les ajouts aux réponses de notes et de paiements (section 3 du contrat) viendront avec les modules concernés : voir [`docs/api-school-settings.md`](../api-school-settings.md).

## À faire côté frontend
Les données simulées recalculent encore les appréciations publiées avec le barème actuel : elles ne suivent pas la section 4 du contrat.
