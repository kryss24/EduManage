# Contrat — Contrôles automatiques

- **Statut** : backend et écrans livrés (`SCRUM-52`).
- **But** : signaler à la direction ce qui ne colle pas entre l'emploi du temps, le pointage et l'appel.
- **Offre** : Premium (`automatic_checks`). Sinon `403 plan_feature_unavailable`.

## 1. Routes

Toutes demandent `attendance` niveau A.

| Route | Effet |
|---|---|
| `GET /api/checks/` avec `closed`, `subject`, `page` (facultatifs) | Constats à traiter, ou déjà traités avec `closed=true` |
| `GET /api/checks/{id}/` | Un constat, avec `lines` : ce qui a été noté, quand et par qui |
| `POST /api/checks/{id}/close/` avec `{ comment? }` | Marque comme traité. Déjà traité : `409 already_closed` |
| `POST /api/checks/{id}/reopen/` | Remet à traiter. Constat pas traité à la main : `409 not_closed` |

`subject` : `ROLL_CALL` (appel), `CHECK_IN` (pointage) ou `ABSENCE`. La liste ajoute `open_count` : tous les constats à traiter, quel que soit le filtre.

Un constat : `{ id, kind, label, day, time, who, student, teacher, classroom, classroom_name, comment, closed_at, closed_by }`. `closed_by` vide avec `closed_at` rempli : la situation s'est réglée d'elle-même.

## 2. Les six contrôles

| `kind` | Signalé quand | Se règle seul quand |
|---|---|---|
| `MISSING_CHECK_IN` | Pas d'arrivée après le délai de retard | L'arrivée est notée |
| `MISSING_ROLL_CALL` | Cours fini sans appel, dans une classe qui a des élèves | L'appel est fait |
| `WRONG_ROOM` | Autre salle scannée | La direction reprend l'arrivée |
| `LEFT_DURING_DAY` | Présent à un appel, absent au suivant ; une fois par élève et par jour | L'appel est corrigé ou l'absence justifiée |
| `PHONE_CLOCK` | Heure d'un téléphone à vérifier | |
| `REPEATED_ABSENCES` | Heures non justifiées dans la séquence, à chaque palier : 10 h, 20 h… | Le total repasse sous le palier |

- Un constat traité par la direction ne revient jamais. Un constat réglé seul revient si la situation redevient vraie.
- **Un jour sans aucun appel ni aucune arrivée ne signale ni cours sans pointage ni appel non fait** : c'est sans doute un jour férié. Une école qui n'a jamais fait l'appel dans l'année n'est pas signalée non plus.
- Contrôle toutes les 15 minutes, puis une relecture des huit derniers jours chaque nuit ([`deploiement-cron.md`](../deploiement-cron.md)). Une correction, une arrivée notée ou une justification relance le contrôle aussitôt.
- Le journal d'audit ne contient pas le commentaire : il peut parler de la santé d'un élève.

## 3. Réglages

Dans `/api/school-settings/` : `check_missing_check_in`, `check_missing_roll_call`, `check_wrong_room`, `check_left_during_day`, `check_phone_clock`, `check_repeated_absences` (tous à `true` au départ) et `repeated_absence_hours` (10 au départ, de 1 à 200).
