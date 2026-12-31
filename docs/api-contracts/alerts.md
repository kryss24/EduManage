# Contrat — Alertes aux parents

- **Statut** : backend et écrans livrés (`SCRUM-52`).
- **But** : prévenir le parent le jour même, dans EduManage et sur son téléphone.
- **Offre** : à partir de Standard (`parent_messages`). La direction peut les couper : `absence_alerts` dans `/api/school-settings/` (`true` au départ).

## 1. Quand un message part

À la fin de l'appel, pour un enfant absent ou en retard : **une fois par enfant et par demi-journée**, à chaque parent relié.

- Notification de catégorie `ATTENDANCE`. `link` : `/parent/attendance?child=<id>`, avec `&reason=AAAA-MM-JJ` quand l'école attend un motif pour ce jour.
- Appel corrigé : un second message part seulement si l'état de la demi-journée change (« … était bien présente »).
- Appel fait pour un jour passé : message dans EduManage, le téléphone ne sonne pas.
- La réponse de l'école à un motif est aussi de catégorie `ATTENDANCE`.

## 2. Téléphones

Routes du compte parent, sous `/api/parent/alerts/` :

| Route | Effet |
|---|---|
| `GET /` | `{ public_key, devices: [{ id, name, fingerprint, discreet, created_at }] }`. `public_key` à `null` : alertes pas configurées sur le serveur |
| `POST /devices/` avec `{ endpoint, p256dh, auth }` | Active cet appareil. `409 alerts_unavailable` sans clé |
| `PATCH /devices/{id}/` avec `{ discreet }` | `true` : « Vous avez un message de l'école. », sans le prénom |
| `DELETE /devices/{id}/` | Arrête les alertes de cet appareil |
| `POST /devices/{id}/test/` | Envoie un essai, 10 par heure. `409 device_gone` ou `push_failed` |

- L'adresse d'envoi (`endpoint`) n'est jamais renvoyée. L'appareil se reconnaît à `fingerprint`, le SHA-256 de cette adresse.
- Cinq appareils par compte ; le plus ancien est retiré au sixième.
- Un appareil n'alerte que le dernier compte qui l'a demandé. **La déconnexion arrête ses alertes** : le navigateur supprime l'adresse, et le serveur l'oublie à l'envoi suivant.
- Message reçu par le navigateur : `{ title, body, url, tag }`. Une alerte non remise après 6 heures est abandonnée.
- Envoi par `run_worker`, 3 essais. Sans lui, les messages restent dans EduManage.
- Sur iPhone, il faut d'abord installer l'application sur l'écran d'accueil (iOS 16.4 ou plus).
