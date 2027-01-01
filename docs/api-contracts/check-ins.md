# Contrat — Pointage des enseignants

- **Statut** : backend et écrans livrés (`SCRUM-50`).
- **But** : savoir quand chaque enseignant est arrivé, sans registre papier. L'enseignant scanne le QR affiché dans sa salle, puis fait l'appel.
- **Offre** : à partir de Standard (`teacher_check_in`). Éteint au départ : la direction l'active.

## 1. Routes

| Route | Droits |
|---|---|
| `GET /api/check-ins/mine/` | `attendance` niveau E, avec une fiche d'enseignant dans l'école (`404` sinon) |
| `POST /api/check-ins/` avec `{ code }` | idem |
| `GET /api/check-ins/arrivals/` avec `date` (facultatif) | niveau A |
| `POST /api/check-ins/arrivals/` | niveau A |
| `GET /api/check-ins/teachers/{id}/` avec `month` (`AAAA-MM`, facultatif) | niveau A |
| `POST /api/check-ins/teachers/{id}/unlink-phone/` | niveau A |
| `GET /api/check-ins/room-codes/` | niveau A |
| `POST /api/check-ins/room-codes/{id}/renew/` | niveau A |

## 2. Réglages

Dans `/api/school-settings/`, modifiés par la direction :

| Champ | Départ | Sens |
|---|---|---|
| `check_in_enabled` | `false` | Le pointage est utilisé. L'activer en Starter : `403 plan_feature_unavailable` |
| `check_in_mode` | `HALF_DAY` | `HALF_DAY` : une arrivée par demi-journée. `LESSON` : une par cours |
| `check_in_opens_before` | `10` | De 0 à 60 minutes avant le début |
| `check_in_late_after` | `15` | De 1 à 60 minutes. Sous ce délai, l'enseignant est à l'heure |

Le début de l'après-midi est celui de l'appel (`afternoon_starts_at`). Rien n'est attendu avant le jour de l'activation. Quand le pointage est actif, l'appel s'ouvre en même temps que lui.

## 3. Une arrivée attendue

`{ teacher, date, start_time, end_time, label, expected_room, state, arrived_at, late_minutes, other_room, noted_reason, doubt }`

- `state` : `ON_TIME`, `LATE`, `ABSENT`, `MISSING` (pas de pointage après le délai) ou `WAITING`.
- Les arrivées viennent de l'emploi du temps, changements compris : un cours annulé n'est pas attendu, un remplaçant l'est à la place du titulaire.
- Une arrivée notée garde son horaire et sa salle, même si l'emploi du temps ou le réglage change ensuite.
- `other_room` : la salle scannée, quand ce n'est pas la salle prévue. L'arrivée est notée quand même.
- `noted_reason` : motif, quand la direction a noté l'arrivée.

## 4. Pointer

Le QR contient seulement un code tiré au hasard (UUID), sans adresse ni donnée. La réponse est celle de `mine` : `{ active, open, next, lesson, roll_call, week }`, où `roll_call` est l'appel qui reste à faire. Scanner deux fois ne change rien : la première heure reste. L'heure est celle du serveur, sauf [sans réseau](#8-arrivée-scannée-sans-réseau).

**Un téléphone par enseignant.** Le premier pointage pose le cookie `edumanage_phone` (`HttpOnly`, 400 jours) et lie le téléphone. La base n'en garde qu'une empreinte et un nom simple (« Téléphone Android »).

| Refus `409` | Sens |
|---|---|
| `check_in_disabled` | Pointage éteint |
| `room_qr_unknown` | QR d'une autre école, renouvelé, ou d'une salle retirée |
| `too_early`, `no_lesson_today` | Rien à pointer maintenant |
| `phone_not_linked` | Un autre téléphone est déjà lié à cet enseignant |
| `phone_already_used` | Ce téléphone est lié à un collègue de l'école |

## 5. Noter ou corriger

`{ teacher, date, start_time, status, arrived_at?, reason }`, avec `status` à `PRESENT` (l'heure est alors obligatoire) ou `ABSENT`. Le motif est obligatoire. L'ancienne et la nouvelle valeur, l'auteur et le motif sont gardés ; `arrivals` montre les dix dernières corrections de l'école. Le journal d'audit ne contient pas le motif.

Refus `409` : `lesson_not_started`, `nothing_to_correct`. Aucune arrivée attendue à ce moment : `404`.

## 6. QR des salles

`{ results: [{ id, name, usual_classroom, code, created_at }] }`. Renouveler crée un nouveau code : l'ancienne affiche ne marche plus aussitôt.

## 7. Contrat de l'enseignant

`contract_type` (`PERMANENT` au départ, ou `HOURLY`) et `hourly_rate` (FCFA, obligatoire pour `HOURLY`) sont dans `/api/teachers/`, avec les mêmes droits que `monthly_salary`. Ils existent dans toutes les offres. Ils servent à la paie : voir [`payroll.md`](payroll.md).

## 8. Arrivée scannée sans réseau

`POST /api/check-ins/` avec `{ code, phone_time: { at, sent_at } }` (`SCRUM-51`). L'heure du téléphone compte. `doubt` (`CLOCK`, `LATE` ou `null`) la signale à la direction, avec les mêmes règles que [l'appel](attendance.md#7-cartes-scannées-et-envoi-différé).

Sans réseau, le téléphone ne connaît pas les QR des salles : il ne peut pas dire si c'est la bonne. Le serveur contrôle à l'envoi. Si le QR a été renouvelé entre-temps, l'arrivée est refusée (`room_qr_unknown`) et la direction peut la noter.
