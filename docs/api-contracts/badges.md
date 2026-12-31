# Contrat — Cartes d'élève à scanner et appel sans réseau

- **Statut** : backend et écrans livrés (`SCRUM-51`).
- **But** : faire l'appel en scannant le QR des cartes, et continuer à travailler quand le réseau tombe.
- **Offre** : le scan est à partir de Standard (`pupil_badges`). L'appel à la main sans réseau marche dans toutes les offres.

## 1. Routes

| Route | Droits |
|---|---|
| `GET /api/badges/students/{id}/` | `students` niveau A |
| `POST /api/badges/students/{id}/replace/` avec `{ remark }` | niveau A |
| `GET /api/badges/offline/` | `attendance` niveau E |

L'appel et le pointage gardent leurs routes : [`attendance.md`](attendance.md#7-cartes-scannées-et-envoi-différé), [`check-ins.md`](check-ins.md#8-arrivée-scannée-sans-réseau).

## 2. La carte

`{ active, current: { code, created_at, last_read_at } | null, previous: [{ id, created_at, ended_on, remark, replaced_by }] }`

- Le QR contient un code tiré au hasard (UUID sans tirets, en majuscules), **sans nom ni matricule**.
- Une seule carte en service par élève et par année scolaire. Elle est créée **à la première impression**.
- `replace` refuse l'ancienne carte aussitôt et en crée une autre, à imprimer. Sans carte en service : `409 no_card`.
- `active` est faux quand l'offre n'a pas le scan. Les cartes sont alors imprimées sans QR.
- Le QR se place dans un modèle de l'école avec la zone [`qr_code`](document-templates.md#3-zones).

## 3. Ce que le téléphone garde

`{ server_time, timezone, until, late_after_minutes, opens_before, slots, classrooms: [{ id, name, pupils: [{ id, first_name, last_name, photo_url, card_code }] }], check_in: { active, opens_before, late_after, shifts } }`

- Les sept prochains jours de l'enseignant connecté, et seulement les classes de ses cours.
- `server_time` sert à corriger l'horloge du téléphone.
- L'application relit ces données toutes les 30 minutes. Elle les efface à la déconnexion, ou après sept jours sans réseau.
