# API — Enseignants, affectations et matières (SCRUM-13, SCRUM-39)

Contrat d'origine : [`api-contracts/teachers-subjects.md`](api-contracts/teachers-subjects.md) ; différences : [`teachers-subjects-ecarts.md`](api-contracts/teachers-subjects-ecarts.md).

## 1. Droits

| Rôle | Enseignants (`teachers`) | Affectations et matières (`classrooms`) |
|---|---|---|
| `SCHOOL_ADMIN`, `SUPER_ADMIN` (avec `X-School-Id`) | Tout | Tout |
| `TEACHER` | Lecture : sa fiche et les collègues de ses classes | Lecture : ses classes |
| `PARENT`, `CASHIER` | Aucun | Aucun |

Une ressource hors de portée renvoie `404`.

**Salaire** : `monthly_salary` n'apparaît que pour un rôle ayant la fonctionnalité `teacher_salaries`. Pour un enseignant, même sur sa propre fiche, **la clé est absente** (pas `null`). Le caissier lit les salaires par [`/api/salaries/`](api-finance-salaries-reports.md), pas ici ; l'enseignant retrouve ses versements sur `/api/teachers/me/salaries/`.

**Écriture des matières** : la matrice donne `grades` en écriture aux enseignants, mais un coefficient change les moyennes de toute une classe. Les matières suivent donc `classrooms` : seule la direction les modifie.

## 2. Enseignants

| Méthode et route | Effet |
|---|---|
| `GET /api/teachers/` | Liste paginée. Filtres `classroom`, `language_section`, `is_active` ; `search` (nom, prénom, e-mail, téléphone) ; `ordering` : `last_name`, `first_name`, `language_section` |
| `POST /api/teachers/` | Crée la fiche, ses affectations et son compte. Tout ou rien |
| `GET /api/teachers/{id}/` | Fiche, avec `subjects` |
| `PATCH /api/teachers/{id}/` | Modification partielle. Tout ou rien |
| `DELETE /api/teachers/{id}/` | Pour une fiche créée par erreur seulement |

- **E-mail** : obligatoire à la création, unique dans l'école. C'est une adresse de contact ; la changer ne change pas l'adresse de connexion du compte.
- **`classroom_ids`** : liste complète des classes de l'année active. Les affectations des autres années ne changent jamais.
- **`create_account: true`** crée un compte `TEACHER` et envoie l'invitation. Un compte enseignant libre de l'école ayant la même adresse est relié. S'il existe déjà dans une **autre** école, ou s'il est celui d'un parent, son titulaire doit accepter ([section 7](#7-plusieurs-écoles)) ; la réponse est la même.
- **Départ** : `PATCH is_active: false`. Rien n'est effacé, et **son compte reste ouvert** : ajouter `deactivate_account: true` pour le couper. `account_is_active` donne l'accès du compte **à cette école** (`null` : pas de compte). Réactiver l'enseignant ne rouvre pas son compte (`PATCH /api/users/{id}/`).
- Un enseignant désactivé ne reçoit plus de nouvelle classe ni de nouvelle matière.
- `language_section` ne change plus dès que l'enseignant a une classe ou une matière.
- Un enseignant ne voit, d'un collègue, que les classes et matières qu'ils partagent.

## 3. Affectations

| Méthode et route | Effet |
|---|---|
| `GET /api/classrooms/{id}/teachers/` | `fr_teacher`, `en_teacher`, `is_complete` |
| `POST /api/classrooms/{id}/teachers/` | `{"teacher": "<id>"}` ; la section est celle de l'enseignant |
| `DELETE /api/classrooms/{id}/teachers/{assignment_id}/` | Retire l'enseignant |
| `POST /api/classrooms/{id}/teachers/{assignment_id}/replace/` | `{"teacher": "<id>"}` : remplace l'enseignant |

Un seul enseignant par section et par classe. Les classes (`/api/academics/classrooms/`) exposent aussi `staffing` et `staffing_complete`.

**Remplacer** donne au nouvel enseignant le poste et toutes les matières que l'ancien avait dans cette classe, en une seule opération. Il doit être actif et de la même section. Les notes déjà saisies gardent leur auteur ; les autres classes de l'ancien enseignant ne changent pas.

## 4. Matières

| Méthode et route | Effet |
|---|---|
| `GET /api/subjects/`, `GET /api/subjects/{id}/` | Filtres `classroom`, `academic_year`, `teacher` ; `search` ; `ordering` : `name`, `coefficient` |
| `POST /api/subjects/` | Ajoute une matière |
| `POST /api/subjects/bulk/` | De 1 à 50 matières, **toutes ou aucune** ; l'erreur nomme la ligne (« Ligne 3 : … ») |
| `PATCH /api/subjects/{id}/` | Nom, coefficient, enseignant. La classe ne change pas |
| `DELETE /api/subjects/{id}/` | Refusé si des notes existent |

- Nom unique dans la classe, sans tenir compte des majuscules. Coefficient entier ≥ 1.
- L'enseignant doit être affecté à la classe.
- `is_mine` indique à un enseignant ses propres matières.

## 5. Erreurs

| Code | `code` | Cas |
|---|---|---|
| 400 | — | Champ invalide : `{ "<champ>": ["message"] }` |
| 409 | `section_already_assigned` | La classe a déjà un maître pour cette section |
| 409 | `teacher_has_subjects_in_classroom` | Retrait d'un enseignant qui a des matières dans la classe |
| 409 | `teacher_has_assignments` | Changement de section |
| 409 | `teacher_has_dependencies` | Suppression d'un enseignant ayant classes, matières ou notes |
| 409 | `subject_already_exists`, `subject_has_grades` | Matières |
| 409 | `year_archived` | Année archivée |

## 6. Audit

`create_teacher`, `update_teacher`, `delete_teacher`, `assign_teacher`, `unassign_teacher`, `replace_teacher`, `create_subject`, `update_subject`, `delete_subject`. Pour une matière, l'ancienne et la nouvelle valeur sont gardées. Pour un enseignant, seul le nom des champs l'est : ni coordonnées ni salaire.

## 7. Plusieurs écoles

Un enseignant a **un seul compte**, et une fiche `Teacher` par école. Il travaille dans **une école à la fois**. Le principe est celui des parents ([`api-parent.md`](api-parent.md#10-plusieurs-écoles)) : `SchoolAccess` relie le compte à chaque école.

| Route (rôle `TEACHER`) | Effet |
|---|---|
| `GET /api/teacher/schools/` | Ses écoles avec ses classes de l'année active (`results`), et celles qui attendent sa réponse (`requests`) |
| `POST /api/teacher/school-requests/{id}/accept/` | Relie l'école au compte |
| `POST /api/teacher/school-requests/{id}/refuse/` | Retire la demande ; la fiche de l'école reste, sans compte |

- **Toutes les autres routes** se limitent à l'école de `X-School-Id`, sinon à la première. Une école inconnue, coupée ou pas encore acceptée répond `404`, sans distinction. Ces trois routes ignorent l'en-tête.
- **Un enseignant qui a un autre rôle** (parent, direction, caisse) garde le même compte et en change avec [`X-Space`](api-auth.md#en-tête-x-space). Il répond à une demande depuis n'importe lequel. Une direction qui enseigne crée sa fiche avec sa propre adresse, puis accepte.
- **Avant l'accord**, il ne voit que le nom de l'école.
- **Une école ne coupe que son accès** : `deactivate_account` et `/api/users/{id}/deactivate/` n'agissent pas ailleurs. Le compte se ferme quand plus aucune école n'en laisse un.
- **Notes** : enregistrées dans l'école de l'en-tête. Une grille saisie hors connexion doit porter la sienne.
- **Salaires** : chaque école ne voit que ceux qu'elle verse ; `/api/teachers/me/salaries/` se limite à l'école ouverte.

### Ce que l'école ne sait pas

Une école qui saisit une adresse connue ailleurs reçoit les mêmes réponses et la même trace d'audit que pour une adresse nouvelle. Un test compare les deux, de la création à la suppression de la fiche.

**Limites** :

- Après un refus, la fiche redevient sans compte : l'école peut comprendre que l'enseignant a refusé.
- Après l'accord, une note ou un mot aux parents porte le nom du compte, pas celui de la fiche.
- Une adresse saisie dans l'écran des comptes (`POST /api/users/`) répond « déjà utilisée ». Passer par la fiche de l'enseignant.
