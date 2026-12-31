# Contrat — Présences

- **Statut** : backend et écrans livrés (`SCRUM-49`).
- **But** : savoir qui était absent ou en retard, justifier, et reporter les heures au bulletin.

## 1. Routes

| Route | Droits |
|---|---|
| `GET /api/attendance/roll-calls/` avec `date` (facultatif) | `attendance` niveau L : ses cours pour l'enseignant, toute l'école pour la direction |
| `GET /api/attendance/roll-calls/sheet/` avec `classroom`, `date`, `start_time` | idem |
| `POST /api/attendance/roll-calls/` | niveau E, mêmes limites |
| `POST /api/attendance/roll-calls/{id}/correct/` | niveau A |
| `GET /api/attendance/absences/` avec `date`, `classroom`, `student` (facultatifs) | niveau A |
| `GET`, `POST /api/attendance/justifications/` | niveau A |
| `POST /api/attendance/justifications/{id}/decide/` | niveau A |
| `GET /api/attendance/justifications/{id}/proof/` | niveau A |
| `GET /api/parent/children/{id}/attendance/` | parent de l'enfant |
| `POST /api/parent/children/{id}/absence-reasons/` | parent de l'enfant, à partir de Standard |

## 2. Réglages

Dans `/api/school-settings/`, modifiés par la direction :

| Champ | Départ | Sens |
|---|---|---|
| `roll_call_mode` | `HALF_DAY` | `HALF_DAY` : un appel le matin et un l'après-midi. `LESSON` : un appel par cours |
| `afternoon_starts_at` | `12:00` | Un cours qui commence à cette heure ou après est de l'après-midi |
| `late_after_minutes` | `10` | De 1 à 60. Sous ce délai, l'élève compte comme présent |

## 3. Faire l'appel

`{ classroom, date, start_time, marks: [{ student, status, late_minutes? }] }`

- Seuls les absents (`ABSENT`) et les retardataires (`LATE`) sont envoyés. Les autres élèves sont présents.
- Les appels attendus viennent de l'emploi du temps, changements compris : un cours annulé n'est pas demandé, un remplaçant fait l'appel.
- En demi-journée, une absence vaut la durée de tous les cours de la demi-journée.
- L'enseignant fait l'appel le jour même, une fois le cours commencé, ou dès l'ouverture du [pointage](check-ins.md) si l'école l'utilise. La direction peut le faire à sa place, aussi pour un jour passé.
- Un appel terminé garde son cours, son heure et sa durée, même si l'emploi du temps ou le réglage change ensuite. Un cours déjà couvert n'est pas demandé deux fois.

Refus `409` : `roll_call_already_done`, `lesson_not_started`, `roll_call_day_over`, `classroom_empty`, `year_archived`. Cours d'un collègue : `404`.

## 4. Corriger

`{ reason, marks }`, avec seulement les élèves à changer ; `PRESENT` est accepté. Le motif est obligatoire. L'ancienne et la nouvelle valeur, l'auteur et le motif sont gardés et lus par la direction seulement. Sans changement : `409 nothing_to_correct`.

## 5. Justifier

`{ student, start_date, end_date, reason, proof? }` en `multipart/form-data`. Il faut au moins une absence ou un retard entre ces dates.

- Écrit par la direction, le motif est accepté tout de suite. Proposé par un parent, il attend : `decide` avec `{ accepted, answer? }`. La direction peut revenir sur sa décision.
- `state` d'une absence : `TO_JUSTIFY`, `PENDING`, `ACCEPTED` ou `REFUSED`.
- `proof` : photo PNG ou JPG, 4 Mo au plus, redessinée sans ses métadonnées. Lue par la direction seulement.
- Un second motif de parent pour les mêmes dates, avant la réponse : `409 justification_pending`.
- Le parent est prévenu de l'absence ([`alerts.md`](alerts.md)), puis de la réponse, sans le motif. Le journal d'audit ne contient jamais le motif : il peut parler de la santé d'un enfant.

## 6. Bulletin

`absent_minutes`, `unjustified_minutes` et `late_count` sont figés à la publication de la séquence. Une correction ou une justification tardive ne change plus un bulletin publié. Ils restent vides si aucun appel n'a été fait dans la classe pendant la séquence. Un document de l'école peut les placer : zones `absence_hours`, `unjustified_hours` et `late_count`.

## 7. Cartes scannées et envoi différé

Le `POST` accepte en plus (`SCRUM-51`) :

| Champ | Sens |
|---|---|
| `scans` : `[{ code, at }]` | Cartes lues. L'écran calcule le retard avec l'heure du scan et l'envoie dans `marks` |
| `without_card` : `[uuid]` | Élèves présents ou en retard, notés à la main |
| `phone_time` : `{ at, sent_at }` | Appel gardé dans le téléphone : heure de l'appel et heure de l'envoi, sur le même téléphone |
| En-tête `Idempotency-Key` | Un second envoi rend la même réponse, sans second appel ([`idempotence.md`](idempotence.md)) |

- Une carte inconnue ou remplacée ne bloque jamais l'appel : l'élève compte comme venu sans carte.
- Chaque élève de la feuille a `photo_url`, `card_code` (avant l'appel seulement), `read_at` et `without_card`.
- Chaque appel a `without_card` (nombre) et `doubt` : `CLOCK` (horloge du téléphone décalée de plus de 5 minutes), `LATE` (envoyé plus de 48 h après) ou `null`. L'appel compte quand même ; la direction voit l'indication.
- Appel fait par la direction entre-temps : `409 roll_call_already_done`. Le sien reste, celui du téléphone est refusé et l'enseignant le voit.
- Plus de 30 jours après : `409 phone_record_too_old`.
