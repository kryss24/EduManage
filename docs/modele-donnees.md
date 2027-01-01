# Modèle de données — SCRUM-7

Ce document décrit les modèles Django posés par le ticket SCRUM-7 : socle
multi-tenant, utilisateurs, calendrier scolaire, structure (niveaux,
classes, matières), personnes (élèves, enseignants, parents) et notes.
Il ne couvre ni l'API, ni l'authentification, ni les calculs de moyennes
(voir « Règles de calcul » ci-dessous).

## Socle multi-tenant

Chaque école (`tenants.School`) est un tenant isolé. La plupart des
modèles métier héritent de `core.TenantModel`, qui ajoute :

- une clé primaire UUID et un horodatage (`created_at`/`updated_at`),
  via `core.TimeStampedModel` ;
- un champ `school` obligatoire, indexé, en `on_delete=PROTECT` ;
- une vérification générique dans `clean()` : toute clé étrangère locale
  pointant vers un autre `TenantModel` doit référencer un objet de la
  **même** école (sinon `ValidationError`) ;
- `save()` qui appelle systématiquement `full_clean()` avant d'écrire en
  base, afin que ces invariants soient garantis quel que soit le point
  d'entrée (API, shell Django, script de seed).

Les clés étrangères vers `accounts.User` (qui n'est pas un `TenantModel`,
car un `SUPER_ADMIN` n'a pas d'école) sont vérifiées explicitement dans
le `clean()` de chaque modèle concerné (`Teacher.user`, `Guardian.user`,
`Grade.entered_by`).

Les contraintes de base de données (unicité, `CHECK`, `ExclusionConstraint`
PostgreSQL) restent le dernier garde-fou, notamment pour les écritures qui
contournent `save()` (ex. `bulk_create`).

## Diagramme entité-relation

```mermaid
erDiagram
    SCHOOL {
        uuid id
        string name
        string city
        string plan
        string currency
        bool is_active
    }
    SCHOOL_SETTINGS {
        uuid id
        uuid school_id "unique"
        decimal pass_threshold
        decimal grade_step
        json appreciation_bands
        array accepted_payment_methods
        int overdue_grace_days
    }
    USER {
        uuid id
        string email
        string role
        uuid school_id "nullable (SUPER_ADMIN)"
    }
    AUDIT_LOG {
        uuid id
        uuid school_id "nullable"
        uuid user_id "nullable"
        string action
        string entity_type
        string entity_id
        datetime created_at
    }
    ACADEMIC_YEAR {
        uuid id
        uuid school_id
        string label
        date start_date
        date end_date
        bool is_active
        bool is_archived
    }
    SEQUENCE {
        uuid id
        uuid academic_year_id
        int number
        date start_date
        date end_date
    }
    LEVEL {
        uuid id
        uuid school_id
        string name
        int order
    }
    CLASSROOM {
        uuid id
        uuid academic_year_id
        uuid level_id
        string name
        int capacity "nullable"
    }
    TEACHER {
        uuid id
        uuid school_id
        uuid user_id "nullable"
        string email
        string language_section
    }
    CLASSROOM_TEACHER {
        uuid id
        uuid classroom_id
        uuid teacher_id
        string section
    }
    SUBJECT {
        uuid id
        uuid classroom_id
        uuid teacher_id
        string name
        int coefficient
    }
    STUDENT {
        uuid id
        uuid school_id
        string matricule
        string gender
        date birth_date
        bool is_active
    }
    STUDENT_PHOTO {
        uuid id
        uuid student_id "unique"
        bytes data
        string sha256
    }
    FEE_CONFIG {
        uuid id
        uuid classroom_id "unique"
        uuid academic_year_id
        int total_amount
    }
    FEE_INSTALLMENT {
        uuid id
        uuid fee_config_id
        int order
        string label
        int amount
        date due_date
    }
    MATRICULE_COUNTER {
        uuid id
        uuid school_id
        int year
        int last_number
    }
    ENROLLMENT {
        uuid id
        uuid student_id
        uuid classroom_id
        uuid academic_year_id
    }
    GUARDIAN {
        uuid id
        uuid school_id
        uuid user_id "nullable"
        string phone
    }
    STUDENT_GUARDIAN {
        uuid id
        uuid student_id
        uuid guardian_id
        string relationship
    }
    GRADE {
        uuid id
        uuid student_id
        uuid subject_id
        uuid sequence_id
        decimal value
        uuid entered_by_id
    }

    SCHOOL ||--o| SCHOOL_SETTINGS : "règle (optionnel)"
    SCHOOL ||--o{ USER : "rattache (optionnel)"
    SCHOOL ||--o{ ACADEMIC_YEAR : a
    SCHOOL ||--o{ LEVEL : a
    SCHOOL ||--o{ TEACHER : a
    SCHOOL ||--o{ STUDENT : a
    SCHOOL ||--o{ GUARDIAN : a
    SCHOOL ||--o{ AUDIT_LOG : "concerne (optionnel)"
    USER ||--o| TEACHER : "compte de"
    USER ||--o| GUARDIAN : "compte de"
    ACADEMIC_YEAR ||--o{ SEQUENCE : contient
    ACADEMIC_YEAR ||--o{ CLASSROOM : contient
    ACADEMIC_YEAR ||--o{ ENROLLMENT : "pour"
    LEVEL ||--o{ CLASSROOM : regroupe
    CLASSROOM ||--o{ CLASSROOM_TEACHER : affecte
    CLASSROOM ||--o{ SUBJECT : propose
    CLASSROOM ||--o{ ENROLLMENT : accueille
    TEACHER ||--o{ CLASSROOM_TEACHER : enseigne
    TEACHER ||--o{ SUBJECT : enseigne
    STUDENT ||--o| STUDENT_PHOTO : "a pour photo"
    CLASSROOM ||--o| FEE_CONFIG : "a pour pension"
    FEE_CONFIG ||--|{ FEE_INSTALLMENT : "se paie en"
    SCHOOL ||--o{ MATRICULE_COUNTER : numérote
    STUDENT ||--o{ ENROLLMENT : "est inscrit"
    STUDENT ||--o{ STUDENT_GUARDIAN : "a pour tuteur"
    GUARDIAN ||--o{ STUDENT_GUARDIAN : "tuteur de"
    STUDENT ||--o{ GRADE : reçoit
    SUBJECT ||--o{ GRADE : "porte sur"
    SEQUENCE ||--o{ GRADE : "pour"
    USER ||--o{ GRADE : saisit
```

## Description des modèles

### `tenants.School`

Le tenant. N'hérite pas de `TenantModel` (c'est la racine). `plan`
(STARTER/STANDARD/PREMIUM) détermine les quotas et fonctionnalités de
l'école, appliqués par `apps.tenants.plans` (voir [`plans.md`](plans.md)).

### `tenants.SchoolSettings`

Règles choisies par la direction (notes, paiements, reçus, espace parent),
au plus une ligne par école. Sans ligne, les valeurs par défaut du modèle
s'appliquent : toujours lire par
`apps.tenants.school_settings.get_school_settings` (voir
[`api-school-settings.md`](api-school-settings.md)). Les limites sont aussi
des contraintes `CHECK` en base.

### `tenants.SchoolImage`

Logo, cachet et signature, une image par type et par école, 60 Ko au plus.
`School.logo` est inutilisé.

### `accounts.User`

Utilisateur personnalisé (`AbstractBaseUser` + `PermissionsMixin`),
connexion par email. `role` détermine le type de compte (`SUPER_ADMIN`,
`SCHOOL_ADMIN`, `TEACHER`, `PARENT`, `CASHIER`). Un `SUPER_ADMIN` n'a
jamais d'école (`school` nul) ; tous les autres rôles en ont une
(contrainte `CHECK` en base). L'email est normalisé en minuscules et son
unicité est **globale** et insensible à la casse (contrainte sur
`Lower(email)`).

`school` et `role` ne disent que l'origine du compte. Ses accès sont dans `SchoolAccess`.

### `accounts.SchoolAccess`

Accès d'un compte à une école dans un rôle (`SCHOOL_ADMIN`, `TEACHER`, `CASHIER` ou `PARENT`) :
un seul par compte, école et rôle (contrainte). Une personne qui a deux rôles a donc deux accès. `PENDING`
tant que le titulaire n'a pas répondu, puis `ACCEPTED` ; `is_active` permet à
chaque école de ne couper que le sien. `User.is_active` devient faux quand plus
aucune école ne laisse d'accès. Un compte `SUPER_ADMIN` n'en a jamais. `first_name`, `last_name` et `phone` sont ceux que
l'école a saisis : elle ne voit qu'eux quand le compte a été créé ailleurs.

### `core.AuditLog`

Journal d'audit en ajout seulement (`save()`/`delete()` refusent toute
modification ou suppression d'une entrée existante). L'écriture
automatique depuis les vues/services viendra avec les tickets suivants.
`metadata` ne doit jamais contenir de secrets ni de données personnelles
superflues.

### Calendrier : `academics.AcademicYear` / `academics.Sequence`

Une année scolaire par école, avec au plus une année active à la fois
(contrainte d'unicité partielle). Les séquences (1 à 6) appartiennent à
une année et ne peuvent pas se chevaucher entre elles, ni les années
entre elles, au sein d'une même école — via des `ExclusionConstraint`
PostgreSQL sur `daterange(start_date, end_date, '[]')` (nécessite
l'extension `btree_gist`, activée par la migration). Le trimestre
(`Sequence.trimester`) est une propriété calculée (`(numéro + 1) // 2`),
jamais stockée.

### Structure : `academics.Level` / `Classroom` / `Teacher` /
`ClassroomTeacher` / `Subject`

- `Level` : niveau scolaire (CP1…CM2, personnalisable), unique par école
  (nom et ordre).
- `Classroom` : une classe pour une année scolaire et un niveau donnés, avec
  une capacité facultative (au moins 1), appliquée aux inscriptions.
- `Teacher` : profil enseignant, avec un compte `User` optionnel
  (`role=TEACHER`, relié à cette école ; une fiche par école) et une section linguistique (FR/EN).
  `email` est l'adresse de contact, unique dans l'école ; l'adresse de
  connexion est celle du compte.
- `ClassroomTeacher` : affectation d'un enseignant à une classe pour une
  section donnée (au plus un enseignant par section et par classe ; un
  enseignant n'est affecté qu'une fois par classe). La règle « exactement
  un enseignant FR et un EN par classe » est une règle de *complétude*,
  exposée par `staffing_complete` dans l'API, pas une contrainte.
- `Subject` : matière propre à une classe, rattachée à un enseignant qui
  doit être affecté à cette classe via `ClassroomTeacher` (vérifié dans
  `clean()`). Son nom est unique dans la classe, majuscules ignorées.

### Personnes : `Student` / `Enrollment` / `Guardian` / `StudentGuardian`

- `Student` n'a **pas** de clé étrangère vers `Classroom` : l'affectation
  passe par `Enrollment`, qui lie un élève, une classe et une année
  scolaire (un élève n'a qu'une classe par année). `Enrollment.save()`
  aligne automatiquement `academic_year` sur celui de la classe.
- `Student.is_active` distingue les élèves partis, qui ne prennent plus de
  place. `Student.photo` est inutilisé : la photo est dans `StudentPhoto`
  (image ré-encodée, 60 Ko au plus, une par élève).
- `MatriculeCounter` : dernier numéro de matricule attribué, par école et
  par année de rentrée.
- `Guardian` modélise un parent/tuteur, avec un compte `User` optionnel
  (`role=PARENT`, relié à cette école) : un même compte a une fiche par école. `StudentGuardian` relie élèves et tuteurs
  (plusieurs tuteurs par élève, plusieurs élèves par tuteur), avec un lien
  de parenté optionnel.

### `grades.Grade`

Une note par élève/matière/séquence (0 à 20, deux décimales). `clean()`
vérifie que la séquence appartient à l'année scolaire de la classe de la
matière, que l'élève est inscrit dans cette classe pour cette année, et
que l'auteur de la saisie (`entered_by`) appartient à la même école (ou
est `SUPER_ADMIN`). **Moyennes, rangs et appréciations sont calculés à la
lecture ; seul le bulletin les enregistre, à la publication.**

### Validation des notes : `grades.ClassroomSequence` / `GradeWorkflowEvent`

- `ClassroomSequence` : état des notes d'une classe pour une séquence, avec
  l'auteur et la date de chaque étape. Sans ligne, l'état est `OPEN`.
- `GradeWorkflowEvent` : historique, une ligne par étape, jamais modifiée.

### Bulletins : `grades.ReportCard` / `ReportCardLine`

Copie figée des résultats d'un élève pour une séquence, une ligne par matière.
Ni modifiable ni supprimable. C'est une duplication voulue : les réglages et
les coefficients peuvent changer ensuite. Voir
[`api-grade-workflow.md`](api-grade-workflow.md#6-publication).

### Tableaux d'honneur : `grades.HonorRoll`, `HonorRollRemoval`

- `HonorRoll` : une classe et une période, avec une **copie** de la moyenne minimale. Les élèves ne sont pas enregistrés : ils se déduisent des bulletins, qui ne changent plus.
- `HonorRollRemoval` : élève retiré par la direction, avec le motif et l'auteur.
- Réglages : fréquence et moyenne minimale dans `tenants.SchoolSettings`, moyenne propre à une classe dans `Classroom.honor_roll_min_average` (vide : celle de l'école).

### Emploi du temps : `scheduling.Period`, `Room`, `TimetableEntry`, `TimetableChange`

- `Period` : plage de la journée, la même chaque jour ; une pause ne reçoit pas de cours. `Room` : salle, désactivée plutôt que supprimée.
- `TimetableEntry` : cours de chaque semaine. L'année et l'enseignant sont **copiés** de la classe et de la matière, pour que la base refuse elle-même qu'une classe, un enseignant ou une salle soit à deux endroits. Ils suivent un changement d'enseignant.
- `TimetableChange` : cours annulé, déplacé ou remplacé à une seule date ; supprimé avec son cours.

### Présences : `attendance.RollCall`, `Absence`, `RollCallCorrection`, `Justification`, `JustificationProof`

- `RollCall` : appel terminé d'un cours ou d'une demi-journée. Le cours, l'heure et la durée sont **copiés** : l'emploi du temps peut changer sans toucher au passé.
- `Absence` : un élève absent ou en retard. Sans ligne, il était présent.
- `RollCallCorrection` : ancienne et nouvelle valeur, motif et auteur ; ni modifiable ni supprimable.
- `Justification` : motif pour une période, écrit par la direction ou proposé par un parent. L'état d'une absence s'en déduit, il n'est pas recopié.
- `JustificationProof` : photo du justificatif, à part pour ne jamais alourdir une liste.
- `ReportCard` garde les minutes d'absence, celles non justifiées et le nombre de retards au moment de la publication.
- Jours de cours : `tenants.SchoolSettings.school_days`, chiffres de 1 (lundi) à 7.

### Pointage : `checkins.CheckIn`, `CheckInCorrection`, `TeacherPhone`

- `CheckIn` : arrivée d'un enseignant pour un cours ou une demi-journée, scannée ou notée par la direction. L'horaire, le libellé et les salles sont **copiés** : l'emploi du temps peut changer sans toucher au passé. Un enseignant qui a des arrivées ne peut plus être supprimé, seulement désactivé.
- `CheckInCorrection` : ancienne et nouvelle valeur, motif et auteur ; ni modifiable ni supprimable.
- `TeacherPhone` : un téléphone par enseignant et par école. Seule l'empreinte SHA-256 du cookie est gardée.
- `scheduling.Room.qr_token` : code du QR de la salle, remplacé quand la direction le renouvelle.
- `academics.Teacher.contract_type` et `hourly_rate` : permanent ou vacataire, avec son taux horaire.

### Cartes d'élève : `badges.PupilCard`, `CardReading`

- `PupilCard` : carte d'un élève pour une année scolaire. La base refuse deux cartes en service. Une carte remplacée est gardée, avec sa date, sa remarque et son auteur.
- `CardReading` : élève passé à l'appel par sa carte, avec l'heure. Sans heure, il était là sans sa carte.
- `RollCall.doubt` et `CheckIn.doubt` : heure donnée par un téléphone, à vérifier par la direction.

### Contrôles et alertes : `checks.Finding`, `alerts.PushDevice`, `PushDelivery`

- `Finding` : situation à vérifier. `key` la désigne : la même n'est jamais créée deux fois. Fermée sans auteur, elle s'est réglée d'elle-même.
- `PushDevice` : téléphone d'un compte, sans école. L'adresse d'envoi est unique par son empreinte ; un téléphone n'appartient qu'à un compte.
- `PushDelivery` : file des alertes à envoyer, vidée après l'envoi ou trois échecs.
- `communications.Notification.category` : `ATTENDANCE` pour les absences.

### Paie à l'heure : `payroll.TeachingHour`, `HourCorrection`, `Deduction`, `SalaryLine`

- `TeachingHour` : cours passé d'un vacataire, **recopié** de l'emploi du temps. La base refuse deux fois le même cours, un rejet sans motif et une décision sans date.
- `HourCorrection` : erreur sur un cours déjà payé ; minutes négatives si elles sont à retirer, au taux payé ce mois-là.
- `Deduction` : décision de la direction pour un permanent et un mois ; 0 pour « rien à retenir ».
- `SalaryLine` : détail d'un versement, écrit une fois. La somme des lignes est le montant payé.
- `salary` rempli sur une heure, une correction ou une retenue : elle est réglée et ne change plus.

### Nouvelle année : `rollover.YearPlan`, `PupilDecision`, `VacantPost`

- `YearPlan` : année de départ, étape et réponses (JSON). `year` reste vide tant que rien n'est créé ; une seule préparation ouverte par école.
- `PupilDecision` : décision de la direction pour un élève, ou décision appliquée à sa réinscription. `target` désigne une classe prévue, puis la vraie classe.
- `VacantPost` : section d'une classe recopiée sans enseignant. Supprimé dès qu'il est pourvu.
- `AcademicYear.debts_waived` : impayés cachés aux parents, jamais effacés.

### Modèles de l'école : `reports.DocumentTemplate`, `TemplatePage`, `TemplateVersion`

- `DocumentTemplate` : type (bulletin, carte ou tableau d'honneur), nom, taille en mm, `zones` (brouillon), `is_used`, `archived_at`. Un seul utilisé par école et par type.
- `TemplatePage` : image d'une face (JPEG en base), jamais modifiée.
- `TemplateVersion` : zones figées à chaque mise en service. `grades.ReportCard.template_version` y renvoie : un bulletin publié garde son modèle. Un modèle qui a servi est archivé, pas supprimé.

### Exports : `reports.ExportJob`

File d'attente et archives des bulletins d'une classe, supprimées après 24 h.
Donnée technique : elle suit la suppression de son auteur, de la classe ou de
la séquence. Un seul export en cours par auteur, classe et séquence.

### Finance : `finance.FeeConfig` / `FeeInstallment`

- `FeeConfig` : pension demandée à chaque élève d'une classe (une par
  classe, donc par année). `academic_year` est repris de la classe.
- `FeeInstallment` : tranche numérotée, avec montant et échéance. La base
  garantit des montants positifs et un ordre unique ; la somme des tranches
  et l'ordre des échéances sont garantis par les services.
- `Payment` : versement d'un élève sur une tranche ; la classe et l'année
  sont celles de la tranche. Jamais supprimé : il passe à `CANCELLED`, avec
  auteur, date et motif, ce que la base impose.
- `Receipt` : reçu d'un paiement, numéro unique dans l'école.
- `ReceiptCounter` : dernier numéro attribué, par école et année civile.
- `SalaryPayment` : salaire d'un enseignant pour un mois (`month`, toujours le
  premier jour). La base garantit un seul versement valide par enseignant et
  par mois. Jamais supprimé, annulé comme un paiement.
- `SalaryCounter` : dernière référence de salaire, par école et année civile.

### Communication : `communications.Notification` / `SupportRequest` / `SupportMessage` / `SchoolNotice`

- `Notification` : message court pour un utilisateur. `event` désigne ce qui
  l'a causée ; la base interdit deux notifications du même évènement à la même
  personne. Supprimée après 180 jours.
- `SupportRequest` : demande d'un parent. Le statut dit qui doit agir ; la base
  interdit « réglée » sans l'accord daté du parent et de l'école.
- `SupportMessage` : message d'une demande, jamais modifié.
- `SchoolNotice` : mot à toute l'école, à une classe ou aux parents d'un élève.
  Il est supprimé avec sa classe ou son élève.

Voir [`api-parent.md`](api-parent.md).

### `core.IdempotencyRecord`

Réponse déjà donnée à une requête d'écriture, gardée 48 h pour qu'un envoi
répété soit sans effet. Donnée technique, sans lien avec le métier.

### Usage et licences : `platform.*` (SCRUM-47)

- `UsageCounter` : nombre d'actions et d'erreurs, et tranches de temps de
  réponse, par école, jour, tranche de quatre heures et module. Aucune personne.
- `ActiveDay` : une ligne par compte, rôle, école et jour. Ne sert qu'à compter
  des personnes différentes ; aucune route ne la montre. Effacée après 100 jours,
  comme `UsageCounter`.
- `Licence` : modules d'une offre, et licences qu'elle contient. **Rien n'est
  encore appliqué aux écoles** (voir [`plans.md`](plans.md)).
- `Publisher` : une seule ligne, l'éditeur affiché dans les mentions légales.

### Accords des parents : `consents.*` (SCRUM-47)

- `TermsAcceptance` : version des conditions acceptée par un compte.
- `PhotoConsent` : réponse d'un parent **pour un enfant**. Un refus supprime la
  photo de cet enfant et empêche d'en ajouter ; ses frères et sœurs ne changent pas.

Les deux ne reçoivent que des ajouts : l'historique est la preuve.

## Modèles prévus (hors de ce ticket)

- **Bulletins** : résultats par trimestre et par année.
- **Absences** : présence, justificatifs, notifications aux parents.
- **SMS et notifications push** vers les parents.

## Décisions et écarts par rapport au cahier des charges

- **`Enrollment` au lieu de `Student.classe_id`** : un élève change de
  classe chaque année ; une FK directe aurait empêché de conserver
  l'historique des années précédentes.
- **`ClassroomTeacher` au lieu de `Teacher.classe_id`** : un enseignant
  peut être affecté à plusieurs classes (et une classe a deux
  enseignants, FR et EN) ; une FK directe sur `Teacher` ne le permettrait
  pas.
- **Un seul compte `User` plus un profil (`Guardian`/`Teacher`)** plutôt
  que des champs d'authentification dupliqués sur chaque profil métier.
- **La pension est portée par `FeeConfig`**, pas par `Classroom`.
- **Clés primaires UUID** partout (plutôt que des entiers auto-incrémentés)
  pour éviter de fuiter un ordre/volume d'inscription et simplifier une
  éventuelle réplication multi-région plus tard.
- **Email unique globalement** (pas par école) : une adresse, un compte. Depuis
  SCRUM-38 à SCRUM-41, `SchoolAccess` relie ce compte à une ou plusieurs écoles, dans un ou
  plusieurs rôles. `GradeWorkflowEvent.own_grades` et `SchoolNotice.from_direction` gardent le
  rôle joué au moment d'agir : on ne peut plus le déduire du compte.
- **Montants en entiers FCFA** (`Teacher.monthly_salary`) : pas de
  décimales pour une devise qui n'en utilise pas.
- **Séquences avec trimestre calculé**, jamais stocké, pour éviter toute
  incohérence si le découpage venait à changer.

## Règles de calcul (à valider par l'école)

Codées dans `apps/grades/calculations.py`, seul endroit à changer. Tant qu'une
séquence n'est pas publiée, tout est calculé à la lecture, en `Decimal`, arrondi à deux décimales (5 vers le haut) :

- **Moyenne de séquence** = Σ(note × coefficient) ÷ Σ(coefficients des
  matières notées). Une matière sans note ne compte pas ; sans aucune note,
  il n'y a pas de moyenne.
- **Moyenne de trimestre** = moyenne de ses deux séquences ; absente tant
  qu'il en manque une.
- **Moyenne annuelle** = moyenne des séquences qui ont une moyenne.
- **Moyennes de trimestre et d'année** : à partir des moyennes de séquence
  déjà arrondies, pour qu'un parent retrouve le même résultat à la main.
- **Note de passage, précision des notes et appréciations** : réglages de
  chaque école, regroupés dans `GradingPolicy`.
- **Rang** = ordre décroissant de la moyenne arrondie au sein de la classe ;
  ex æquo 1, 2, 2, 4 ; sans moyenne, pas de rang.
