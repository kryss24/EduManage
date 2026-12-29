# API — Reçus, bulletins et identité de l'école (SCRUM-20, SCRUM-22, SCRUM-44, SCRUM-45)

Contrat d'origine : [`api-contracts/documents.md`](api-contracts/documents.md) ; différences : [`documents-ecarts.md`](api-contracts/documents-ecarts.md). Fabrication des PDF : [`pdf.md`](pdf.md).

## 1. Routes

| Route | Direction | Enseignant | Caissier | Parent |
|---|---|---|---|---|
| `GET /api/payments/{id}/receipt.pdf` | Oui | 403 | Oui | Ses enfants, sinon 404 |
| `GET /api/students/{id}/report-card.pdf?sequence=` | Oui | Ses classes, sinon 404 | 403 | **403, même pour son enfant** |
| `POST /api/classrooms/{id}/report-cards/export/` | Oui | Ses classes, sinon 404 | 403 | 403 |
| `GET /api/documents/exports/{id}/` et `…/download/` | Tous ceux de l'école | Les siens, sinon 404 | 403 | 403 |
| `GET /api/school-settings/images/` | Oui | 403 | 403 | 403 |
| `GET /api/school-settings/images/logo/` | Oui | Oui | Oui | Oui |
| `GET /api/school-settings/images/{stamp,signature}/` | Oui | 403 | 403 | 403 |
| `POST`, `DELETE /api/school-settings/images/{logo,stamp,signature}/` | Oui | 403 | 403 | 403 |
| `/api/document-templates/…` (modèles de l'école) | Oui | 403 | 403 | 403 |
| `POST /api/student-cards/print/` | Oui | 403 | 403 | 403 |
| `POST /api/honor-rolls/print/` | Oui | 403 | 403 | 403 |

Modèles et cartes : [`document-templates.md`](api-contracts/document-templates.md). Tableaux d'honneur : [`honor-rolls.md`](api-contracts/honor-rolls.md).

Un `SUPER_ADMIN` a les droits de la direction et envoie `X-School-Id`. Une autre école : `404`. Une erreur est toujours en JSON, même si le client a demandé un PDF.

## 2. Reçu

A5 paysage, comme à l'écran : la souche à gauche, la partie de la famille à droite. Un reçu annulé porte le filigrane « ANNULÉ », la date, l'auteur et le motif. Les heures sont celles de l'école.

## 3. Bulletin

- **Publié** : les résultats viennent du bulletin figé. Changer ensuite une note, un coefficient, le barème ou la note de passage ne le modifie pas.
- **Pas encore publié** : `409 sequence_not_published`, sauf avec `preview=true`. L'aperçu montre les résultats du moment, avec le filigrane « APERÇU », **sans signature ni cachet**. Après la publication, `preview=true` renvoie le bulletin officiel.
- **Élève arrivé après la publication** : `404`.
- L'en-tête (nom, adresse, logo, responsable, signature) et le nom de l'élève sont ceux **du jour du téléchargement** : seuls les résultats sont figés.

- **Modèle de l'école** : le bulletin garde celui qui était en service le jour de la publication.
- **Photo** : imprimée, sauf refus d'un parent pour cet enfant.

## 4. Export d'une classe

1. `POST` avec `{ "sequence": "<uuid>" }` : `202` et un `job_id`. Redemander un export en cours renvoie le même.
2. Interroger `GET /api/documents/exports/{job_id}/` toutes les 2 secondes : `PENDING`, `RUNNING`, `COMPLETED` ou `FAILED`, avec `progress`.
3. Télécharger l'archive ; `409 export_not_ready` avant la fin.

L'archive disparaît 24 h après la demande (`404`), ou dès que son auteur en redemande une pour la même classe et la même séquence. Sans processus `run_worker`, un export reste `PENDING` : voir [`deploiement-worker.md`](deploiement-worker.md).

## 5. Images de l'école

Champ `image`, en `multipart/form-data`. Mêmes contrôles que les photos d'élèves (`apps/core/uploads.py`) : PNG ou JPEG reconnus au contenu, 2 Mo, 8 000 pixels de côté ; l'image est redessinée, sans métadonnées.

Le logo demande l'offre Standard ou Premium (`403 plan_feature_unavailable`). Si l'école repasse en Starter, il est conservé mais n'est plus imprimé.

## 6. Audit

`download_receipt`, `download_report_card` (pas les aperçus), `export_report_cards`, `download_report_cards`, `update_school_identity`, `import_document_template`, `use_document_template`, `use_standard_document`, `delete_document_template`, `print_student_cards`.
