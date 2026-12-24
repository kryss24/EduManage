# Contrats d'API — Reçus et Bulletins PDF (`SCRUM-21`)

- **Statut** : `proposé` (à valider par l'équipe backend avant implémentation Django/DRF)
- **Sprint frontend** : F5 (`SCRUM-21`)

---

## 1. Principes généraux

- Les documents binaires (PDF et archives ZIP) sont servis avec les en-têtes `Content-Type` appropriés et `Content-Disposition: attachment; filename="..."`.
- Le frontend télécharge le flux via `Blob`, crée une URL objet temporaire puis la révoque immédiatement après déclenchement du téléchargement.
- Un **bulletin scolaire** ne peut être généré/téléchargé que si la séquence de la classe a atteint le statut **`PUBLISHED`** (`409 sequence_not_published` sinon).
- Les **exports groupés** d'une classe utilisent une tâche asynchrone côté serveur (`202 Accepted` + polling d'avancement + téléchargement final).

---

## 2. Droits et isolation multi-tenant

- **Reçu PDF** : `SCHOOL_ADMIN` (`A`), `SUPER_ADMIN` (`A` + `X-School-Id`), `CASHIER` (`E`), `PARENT` (`L` pour **ses enfants uniquement**, `404` sinon). `TEACHER` → `403`.
- **Bulletin PDF individuel** : `SCHOOL_ADMIN` (`A`), `SUPER_ADMIN` (`A`), `TEACHER` (`L` pour ses classes affectées, `403` sinon). `CASHIER` et `PARENT` → `403`.
  - **Règle produit** : un parent consulte les résultats publiés (`GET /api/parent/children/{id}/results/`) mais ne télécharge jamais le bulletin, même celui de son enfant. **À aligner côté backend** : `FEATURE_MATRIX["report_cards"][PARENT]` vaut encore `READ` et doit passer à `NONE` (ainsi que `docs/securite.md` et le test de matrice).
- **Export groupé de classe** : `SCHOOL_ADMIN` (`A`), `SUPER_ADMIN` (`A`), `TEACHER` (`E`/`L` pour ses classes affectées — **à valider**). `CASHIER` et `PARENT` → `403`.
- Toute ressource d'une autre école renvoie **`404 Not Found`**.

---

## 3. Endpoints

### 3.1 `GET /api/payments/{payment_id}/receipt.pdf`
Télécharge le reçu officiel au format PDF pour un paiement donné.
- **Réponse `200 OK`** : flux `application/pdf`, `Content-Disposition: attachment; filename="recu-EDU-2026-000001.pdf"`.
- **Mise en page** : reprendre celle de l'écran (`frontend/src/features/payments/ReceiptSheet.tsx`), une feuille de carnet à souche avec les champs de `PaymentReceiptDetailDTO`. Un paiement annulé porte la mention « ANNULÉ », la date, l'auteur et le motif.
- **Erreurs** : `403`, `404`.

### 3.2 `GET /api/students/{student_id}/report-card.pdf`
Télécharge le bulletin PDF individuel d'un élève pour une séquence donnée.
- **Query param obligatoire** : `sequence` (UUID).
- **Conflit (`409 Conflict`)** : `code: "sequence_not_published"` tant que le workflow `(classroom, sequence)` n'est pas `PUBLISHED`.
- **Réponse `200 OK`** : flux `application/pdf`, `Content-Disposition: attachment; filename="bulletin-DEMO-A-0001-seq1.pdf"`.

### 3.3 `POST /api/classrooms/{classroom_id}/report-cards/export/`
Lance l'export groupé asynchrone des bulletins publiés d'une classe.
- **Corps** : `{ "sequence": "<uuid>" }`
- **Conflit (`409 Conflict`)** : `code: "sequence_not_published"` si la séquence n'est pas `PUBLISHED`.
- **Réponse `202 Accepted`** :
```json
{
  "job_id": "9f000000-0000-4000-8000-000000000001",
  "classroom": "55555555-0000-4000-8000-000000000001",
  "classroom_name": "CP1",
  "sequence": "33333333-0000-4000-8000-000000000001",
  "sequence_number": 1,
  "status": "PENDING",
  "progress": 0,
  "total_students": 15,
  "processed_students": 0,
  "filename": null,
  "download_url": null,
  "error": null
}
```

### 3.4 `GET /api/documents/exports/{job_id}/`
Interroge l'état d'avancement d'un export asynchrone.
- **Statuts** : `"PENDING"` | `"RUNNING"` | `"COMPLETED"` | `"FAILED"`.
- Lorsque `status === "COMPLETED"`, `progress = 100`, `filename = "bulletins-CP1-seq1.zip"` et `download_url = "/api/documents/exports/{job_id}/download/"`.

### 3.5 `GET /api/documents/exports/{job_id}/download/`
Télécharge le fichier généré une fois la tâche terminée (`200 OK`, `application/zip`, `Content-Disposition: attachment; filename="bulletins-CP1-seq1.zip"`). Renvoie `409 export_not_ready` si la tâche n'est pas `COMPLETED`.
