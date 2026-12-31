# Contrats d'API — Espace Parent Mobile (`SCRUM-21`)

- **Statut** : implémenté (`SCRUM-21`), voir [`parent-ecarts.md`](parent-ecarts.md)
- **Sprint frontend** : F5 (`SCRUM-21`)
- **Rôle autorisé** : **`PARENT` uniquement** (`403 Forbidden` pour tout autre rôle sur `/api/parent/*`).

---

## 1. Sécurité et cloisonnement strict

1. **Isolation par parent** : chaque requête `/api/parent/*` filtre impérativement sur les élèves rattachés à `request.user` via `Guardian` / `StudentGuardian`.
2. Toute tentative d'accès aux résultats ou à la pension d'un enfant non rattaché renvoie **`404 Not Found`** (jamais `403`, afin de ne pas divulguer l'existence d'un élève).
3. **Publication des notes** : le parent ne voit **jamais** les notes d'une séquence dont `workflow_status !== "PUBLISHED"`. Si la séquence n'est pas publiée, `is_published` vaut `false` et `overall_average`, `rank`, `grades` restent masqués.
4. **Notifications in-app** : aucune dépendance push/SMS en F5 (les alertes sur le téléphone sont venues avec `SCRUM-52`, voir [`alerts.md`](alerts.md)) ; les notifications sont une liste consultée et rafraîchie dans l'application (interrogation toutes les 60 s tant que l'onglet est actif).

---

5. **Plusieurs écoles** (`SCRUM-38`) : voir la section 3.

---

## 2. Endpoints

### 2.1 `GET /api/parent/children/`
Retourne la liste des enfants rattachés au parent connecté.
- **Réponse `200 OK`** : `{ "results": ParentChildDTO[] }`
  - `ParentChildDTO` : `{ student_id, matricule, first_name, last_name, classroom, classroom_name, academic_year, academic_year_label, fr_teacher_name, en_teacher_name }`

### 2.2 `GET /api/parent/children/{student_id}/overview/`
Vue d'accueil mobile d'un enfant (moyenne générale et rang si publiés, notes récentes, évolution sur séquences publiées, carte pension).
- **Query params** : `sequence` (UUID, optionnel — défaut : dernière séquence publiée ou courante).
- **Réponse `200 OK`** :
```json
{
  "child": { "...": "ParentChildDTO" },
  "sequences": [
    { "id": "33333333-0000-4000-8000-000000000001", "number": 1, "trimester": 1, "is_published": true }
  ],
  "selected_sequence": {
    "id": "33333333-0000-4000-8000-000000000001",
    "number": 1,
    "trimester": 1,
    "is_published": true
  },
  "overall_average": 14.35,
  "rank": 2,
  "class_size": 15,
  "appreciation": "Très bien",
  "recent_grades": [
    { "subject_id": "...", "subject_name": "Mathématiques", "coefficient": 3, "value": 15.5, "appreciation": "Très bien" }
  ],
  "evolution": [
    { "sequence_id": "...", "sequence_number": 1, "label": "Séq. 1", "average": 14.35 }
  ],
  "tuition_summary": {
    "overall_status": "PARTIAL",
    "total_due": 145000,
    "total_paid": 125000,
    "total_remaining": 20000,
    "next_installment": {
      "label": "Tranche 2",
      "due_date": "2026-02-15",
      "remaining_amount": 20000
    }
  }
}
```

### 2.3 `GET /api/parent/children/{student_id}/results/`
Résultats détaillés par matière pour une séquence donnée.
- **Query params** : `sequence` (UUID, optionnel).
- **Réponse `200 OK`** :
  `{ child, sequences, selected_sequence, is_published, overall_average, rank, class_size, appreciation, subjects: [{ subject_id, subject_name, coefficient, teacher_name, value, class_average, appreciation }], honor_rolls }`
- `honor_rolls` : tableaux d'honneur obtenus, voir [`honor-rolls.md`](honor-rolls.md#6-parent).

### 2.4 Demandes à l'école : `/api/parent/support-requests/`
Échange suivi jusqu'à l'accord des deux parties : voir [`support-requests.md`](support-requests.md).

### 2.5 `GET /api/parent/notifications/`, `POST /api/parent/notifications/{id}/read/` & `POST /api/parent/notifications/read-all/`
Liste des notifications in-app du parent (`unread_count`, `results[]` avec `id`, `title`, `message`, `category`: `"GRADES" | "PAYMENT" | "GENERAL" | "ATTENDANCE"`, `is_read`, `created_at`, `student_id`).

### 2.6 `GET /api/parent/profile/` & `PATCH /api/parent/profile/`
Profil du parent connecté :
- `GET` → `{ id, first_name, last_name, email, phone, children_count }`
- `PATCH` → `{ first_name, last_name, phone }` (`400` si téléphone invalide ; mise à jour instantanée du profil sans modifier l'e-mail).
- Changement de mot de passe : réutilise `POST /api/auth/change-password/` (`docs/api-auth.md`).

---

## 3. Un parent, plusieurs écoles (`SCRUM-38`)

**Statut** : livré par le frontend (données simulées) et par le backend. Détail : [`api-parent.md`](../api-parent.md#10-plusieurs-écoles), écarts : [`parent-ecarts.md`](parent-ecarts.md).

Un parent a un seul compte pour tous ses enfants. Les routes `/api/parent/*` réunissent ses écoles ; chaque objet dit de laquelle il vient.

| Route | Changement |
|---|---|
| `GET /children/` et objet `child` | `school`, `school_name` en plus |
| `GET /notifications/?school=` | `school`, `school_name` par notification ; filtre facultatif. `unread_count` compte toujours toutes les écoles ; `unread_by_school` : `{ "<id>": 2 }` |
| `POST /notifications/read-all/` | `{ "school"? }` : ne marque que cette école |
| `GET /support-requests/` | `school`, `school_name` par demande |
| `POST /support-requests/` | `school?` : déduite de l'élève, sinon obligatoire si le parent a plusieurs écoles (`400` sur `school`) |
| `GET /schools/` | Nouveau : `{ results: [{ id, name, can_message }], requests: [{ id, school_name, student_names, created_at }] }` |
| `POST /school-requests/{id}/accept/`, `…/refuse/` | Nouveau : `{ "ok": true }`, `404` si la demande n'existe plus ou vise un autre parent |

Routes partagées avec l'école (`/school-settings/`, `/school-notices/`, `/payments/…`, reçu PDF) : le parent envoie l'école de l'enfant dans `X-School-Id`. Sans en-tête, c'est la première école du compte. Une école où il n'a pas d'enfant relié répond `404`, comme une école inconnue.

### Rattachement

1. Une école saisit l'adresse d'un parent qui a déjà un compte. Elle reçoit la même réponse que pour une adresse nouvelle : **elle n'apprend jamais que ce parent est connu ailleurs**.
2. Le parent voit la demande dans son espace, avec le nom de l'école et le prénom de l'élève suivi de l'initiale (`Junior T.`). Rien d'autre n'est montré avant son accord.
3. **Accepter** relie la fiche de cette école au compte. **Refuser** retire la demande ; la fiche de l'école reste sans compte.
4. Modifier son nom ou son téléphone change son compte, commun à toutes ses écoles, mais pas leurs fiches ([écart](parent-ecarts.md)).
