# Sécurité — règles, décisions et comment brancher un nouveau CRUD

Ce document est la référence interne (équipe backend) pour tout ce qui
touche à l'authentification, à l'isolation multi-tenant et aux
permissions. Le guide orienté frontend est [`docs/api-auth.md`](api-auth.md).

## 1. Isolation multi-tenant

**Règle absolue : une requête ne doit jamais pouvoir lire ni modifier une
donnée d'une autre école que la sienne.**

- Pour tout rôle sauf `SUPER_ADMIN`, l'école d'une requête est **toujours**
  `request.user.school` — jamais une valeur envoyée par le client (en-tête,
  paramètre, corps). Voir `apps.core.tenancy.get_request_school`.
- Un `SUPER_ADMIN` n'a pas d'école propre : il doit désigner l'école
  consultée via l'en-tête `X-School-Id` (UUID d'une école existante et
  active). Chaque accès réussi est journalisé (`superadmin_tenant_access`).
- Un objet d'une autre école renvoie **404**, jamais 403 : un 403
  confirmerait son existence à un attaquant qui devine des identifiants.

- **Seconde barrière** : PostgreSQL masque lui-même les lignes des autres écoles
  (Row-Level Security), une fois activée. Voir [`rls.md`](rls.md). Toute
  nouvelle table d'école doit recevoir `isolate_table` dans sa migration, et
  tout code hors requête HTTP doit s'exécuter dans `school_context`.

### Comment brancher un nouveau CRUD (référence : module `apps.academics.api` / ticket SCRUM-10)

L'implémentation réalisée au ticket **SCRUM-10** (`apps/academics/api/`) constitue la **référence d'architecture** pour tous les CRUD métier suivants. Elle sépare rigoureusement la logique :
- `serializers.py` : validation des contraintes locales et inter-champs, sérialisation explicite (jamais `__all__`), champs immuables protégés.
- `filters.py` : filtres déclaratifs `django-filter` et tri strict en liste blanche via `StrictOrderingFilter`.
- `services.py` : logique métier pure (transitions d'états, transactions atomiques, verrouillage `select_for_update`, audit via `record_audit`).
- `views.py` : orchestration HTTP mince avec `TenantScopedViewSetMixin` et `HasFeatureAccess`.

Exemple canonique issu de SCRUM-10 :

```python
from rest_framework.viewsets import ModelViewSet
from apps.core.tenancy import TenantModelSerializer, TenantScopedViewSetMixin, TenantPrimaryKeyRelatedField
from apps.accounts.permissions import HasFeatureAccess
from apps.accounts.scoping import classrooms_visible_to
from apps.academics.models import Classroom, AcademicYear, Level
from apps.academics.api.services import delete_classroom


class ClassroomSerializer(TenantModelSerializer):
    academic_year = TenantPrimaryKeyRelatedField(
        queryset=AcademicYear.objects.all(),
        label="Année scolaire",
    )
    level = TenantPrimaryKeyRelatedField(
        queryset=Level.objects.all(),
        label="Niveau",
    )

    class Meta:
        model = Classroom
        fields = [
            "id",
            "academic_year",
            "level",
            "name",
            "academic_year_label",
            "level_name",
            "students_count",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["created_at", "updated_at"]


class ClassroomViewSet(TenantScopedViewSetMixin, ModelViewSet):
    queryset = Classroom.objects.none()  # Pour drf-spectacular schema generation
    serializer_class = ClassroomSerializer
    permission_classes = [HasFeatureAccess]
    feature = "classrooms"  # Clé de FEATURE_MATRIX
    feature_required_levels = {
        "destroy": "A",  # Suppression réservée aux administrateurs (A)
    }

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Classroom.objects.none()
        school = self.get_school()
        # Filtre sur l'école et applique la restriction de visibilité par rôle (enseignant -> ses classes)
        return classrooms_visible_to(self.request.user, school=school)

    def perform_destroy(self, instance):
        # Délégation au service métier (vérification des dépendances, année archivée, audit)
        delete_classroom(instance, request=self.request)
```

Ce qui est automatique avec ce mixin :

- `get_queryset()` filtre sur l'école de la requête (`for_school(...)`).
- `perform_create()` injecte cette même école, quoi que le corps envoie.
- `get_object()` (donc `retrieve`/`update`/`destroy`) renvoie 404 pour un
  objet d'une autre école, puisqu'il n'est pas dans le queryset filtré.

Si une relation doit pointer vers un autre `TenantModel` (ex. `Classroom`
pour un `Enrollment`), utilisez `TenantPrimaryKeyRelatedField` plutôt que
`PrimaryKeyRelatedField` : le queryset de ce champ est filtré sur l'école de
la requête, donc impossible de référencer un objet d'une autre école
(erreur 400 générique, pas de fuite d'existence).

Pour restreindre la visibilité **au sein** d'une école selon le rôle
(parent → ses enfants, enseignant → ses classes...), réutilisez
`apps.accounts.scoping.students_visible_to`/`classrooms_visible_to` dans
`get_queryset()` plutôt que de dupliquer cette logique.

## 2. Matrice de permissions

Source unique : `apps.accounts.features.FEATURE_MATRIX`. Niveaux : `-`
(aucun), `L` (lecture), `E` (écriture), `A` (administration) ; `A` ⊃ `E` ⊃
`L`. Reproduite ici pour référence rapide (voir le fichier pour la version
faisant foi) :

| Fonctionnalité | SUPER_ADMIN | SCHOOL_ADMIN | TEACHER | PARENT | CASHIER |
|---|---|---|---|---|---|
| `tenants` | A | - | - | - | - |
| `school_settings` | A | A | - | - | - |
| `classrooms` | A | A | L | - | - |
| `students` | A | A | L | L | - |
| `teachers` | A | A | L | - | - |
| `grades` | A | A | E | - | - |
| `attendance` | A | A | E | - | - |
| `report_cards` | A | A | L | - | - |
| `tuition_payments` | A | A | - | L | E |
| `teacher_salaries` | A | A | - | - | E |
| `financial_reports` | A | A | - | - | L |
| `communications` | A | A | E | L | - |

`HasFeatureAccess` applique cette matrice : une vue sans attribut `feature`
refuse l'accès à **tout le monde**, y compris un `SUPER_ADMIN` (échec
fermé — c'est un bug de la vue à corriger, jamais un accès à accorder par
défaut). Le niveau requis dépend par défaut de la méthode HTTP (lecture =
`L`, écriture = `E`) ; surchargeable par action via
`feature_required_levels`.

Exception : `GET /api/school-settings/` est ouvert à tout compte de l'école,
car ces règles s'affichent dans chaque espace et ne contiennent rien de
sensible. Sa modification exige le niveau `A` de `school_settings`.

> [!NOTE]
> **Accès Caissier et Parent aux classes et années scolaires** :
> Dans la matrice actuelle, la fonctionnalité `classrooms` n'accorde aucun droit (`-`)
> aux rôles `CASHIER` et `PARENT` (accès refusé 403 sur `/api/academics/*`).
> Ce point d'architecture sera à réévaluer lors des tickets Finance (besoin d'associer un paiement
> de scolarité à une classe/année) et Espace Parent (consultation de la classe de l'enfant).

> [!NOTE]
> **Photos des élèves** : ce sont des mineurs. Elles sont servies par une route
> qui exige le jeton et applique la visibilité par rôle, jamais par une adresse
> publique. Tout fichier reçu est reconnu à son contenu puis redessiné, sans
> métadonnées (`apps.core.uploads`).
>
> **Cachet et signature** : lisibles par la seule direction, car ils
> permettraient de fabriquer un faux. Un aperçu de bulletin ne les porte jamais.
>
> **Documents** : un texte saisi est toujours neutralisé avant d'entrer dans un
> PDF (`markup`), un nom de fichier passe par `safe_name`, et aucun document
> n'est gardé par le navigateur (`Cache-Control: private, no-store`).
>
> **Salaires des enseignants** : `monthly_salary` est absent des réponses faites
> à un rôle sans la fonctionnalité `teacher_salaries`. Le journal d'audit note
> qu'il a changé, jamais son montant ; de même pour un versement. Un enseignant
> lit ses propres versements, son salaire mensuel et ses reçus sous
> `/api/teachers/me/salaries/`, réservée au rôle `TEACHER` : la matrice lui
> refuse tout le reste.
>
> **Exports CSV** : un texte qui serait exécuté comme une formule par un
> tableur est neutralisé (`apps.core.csv_export`). Chaque export est audité.
> Les impayés donnent au caissier le téléphone d'un tuteur, pour le rappeler.
>
> **Pensions** : le caissier a le niveau « écriture » sur `tuition_payments`
> pour encaisser, mais fixer une pension exige le niveau « administration ». Un
> parent ne voit que les classes de ses enfants, sans effectif ni recette.
>
> **Paiements** : le caissier encaisse, seule la direction annule. Aucun paiement
> ne peut être supprimé ni modifié. Chaque opération est auditée avec son
> auteur, le numéro de reçu et l'élève. Les reçus portent un code d'intégrité
> signé avec `RECEIPT_SIGNING_KEY`, une clé dédiée à ne jamais changer
> ([`api-finance-payments.md`](api-finance-payments.md#7-reçu-infalsifiable)).
>
> **Notes** : un enseignant n'écrit que dans ses propres matières (403 pour
> celle d'un collègue, 404 pour une autre classe), mais lit les moyennes de
> toutes ses classes. Parents et caissiers n'ont accès à aucune de ces routes.
> Le journal d'audit compte les notes changées, sans leurs valeurs.
>
> **Validation et bulletins** : l'enseignant soumet, seule la direction valide,
> renvoie et publie. Hors de l'état « ouverte », aucune note ne se modifie. Un
> bulletin publié est figé, sans modification ni suppression. Un parent n'a
> aucun accès aux bulletins (`report_cards` = `-`) : il lit ses résultats
> publiés par `/api/parent/`, sans le PDF.
>
> **Espace parent** : `children_of(user)` (`apps/communications/children.py`)
> est la seule porte vers un enfant ; toute nouvelle route `/api/parent/*` doit
> passer par elle. Les notifications ne contiennent ni note ni montant. Un
> parent ne modifie pas sa fiche tuteur, dont le téléphone sert à rattacher les
> élèves. Le mot d'un enseignant n'atteint les parents qu'après l'accord de la
> direction, sur le texte exact qu'elle a lu. Voir [`api-parent.md`](api-parent.md).
>
> **Tableaux de bord** : celui de la direction réunit notes et finances ; il est
> réservé à `SCHOOL_ADMIN` et `SUPER_ADMIN` (`IsDirection`), celui de
> l'enseignant à `TEACHER` (`IsTeacher`). Le fil d'activités ne montre que les
> actions d'une liste blanche, sans adresse IP ni `metadata`, et jamais celles
> du super administrateur ([`api-dashboards.md`](api-dashboards.md#3-fil-dactivités)).

## 3. Authentification JWT

- Access : 10 min (`JWT_ACCESS_MINUTES`). Refresh : 8 h
  (`JWT_REFRESH_HOURS`), avec rotation à chaque usage et mise en liste
  noire de l'ancien jeton (`ROTATE_REFRESH_TOKENS`/`BLACKLIST_AFTER_ROTATION`).
  Une rotation redonne 8h : c'est ce qui implémente la règle « session
  expirée après 8h d'inactivité » du cahier des charges.
- Clé de signature (`JWT_SIGNING_KEY`) **dédiée**, distincte de
  `SECRET_KEY` : une fuite de l'une ne compromet pas l'autre. `ISSUER`/
  `AUDIENCE` vérifiés à chaque décodage.
- **Le token n'est jamais une source de vérité pour le rôle ou l'école** :
  `JWTAuthentication` recharge l'utilisateur depuis la base à chaque
  requête (claim `user_id` uniquement), et `SchoolIsActive` vérifie
  `user.school.is_active` à chaque requête. Un token encore valide pour un
  compte ou une école désactivés échoue immédiatement.
- Identifiants UUID : `USER_ID_FIELD`/`USER_ID_CLAIM` configurés ; le claim
  est toujours une chaîne (un UUID n'est pas nativement sérialisable JSON).
- Refresh posé en cookie `HttpOnly`, `Secure` (sauf dev),
  `Path=/api/auth/`, `SameSite` piloté par `AUTH_COOKIE_SAMESITE`. Protection
  CSRF de `refresh`/`logout` par vérification de l'en-tête `Origin`.
- Hachage : Argon2 (nouveaux mots de passe), BCryptSHA256 en second rang
  (pour vérifier d'anciens hash bcrypt sans forcer leur migration
  immédiate). Validateurs : longueur minimale 12, similarité avec les
  attributs du compte, mots de passe courants, entièrement numérique.

## 4. Force brute et énumération

- **django-axes** verrouille un couple (email, IP) après 5 échecs
  consécutifs, pendant 15 minutes, réinitialisé à la première connexion
  réussie. Intégré directement dans `LoginView` (pas via
  `AUTHENTICATION_BACKENDS`/vue Django classique) : voir
  `AxesProxyHandler.is_allowed`/`user_login_failed`/`user_logged_in` dans
  `apps/accounts/views.py`.
  - `AXES_DISABLE_ACCESS_LOG = True` : le journal `AccessLog` d'axes force
    la création d'une session Django à chaque connexion (pour corréler
    connexion/déconnexion par session), ce qui est à la fois inutile et
    indésirable pour une API JWT sans état. Le verrouillage lui-même
    (`AccessAttempt`) n'en dépend pas.
- **Throttling DRF** (par IP : connexion 60/min, renouvellement et anonyme
  600/min ; par compte visé : 10 connexions/min ; authentifié 120/min, 5 demandes d'assistance par heure) sur un cache **partagé** entre workers (base de
  données, voir `createcachetable` dans le README) : indispensable dès
  qu'il y a plus d'un worker gunicorn, sans quoi chaque worker aurait son
  propre compteur.
- Les limites **par IP sont larges** : toute une école, ou les abonnés d'un
  opérateur mobile, partagent une adresse. Les limites basses d'origine (5
  connexions, 20 demandes anonymes par minute) les auraient déconnectés
  ensemble. La protection d'un compte repose sur axes et sur la limite par compte.
- Message de connexion **strictement identique** (`"Identifiants
  invalides."`, même code HTTP) que le compte n'existe pas, que le mot de
  passe soit faux, ou que le compte/l'école soit désactivé. Voir
  `apps.accounts.views._authenticate` : même en l'absence d'utilisateur,
  `User().set_password(password)` fait tourner le hasher pour atténuer une
  différence de temps de réponse exploitable (recette standard de
  `django.contrib.auth.backends.ModelBackend`).

### Invitations et mot de passe oublié (SCRUM-11)

- **Aucun jeton n'est stocké** : un lien contient un HMAC (sel distinct par
  usage) calculé sur le hash du mot de passe actuel. Changer le mot de passe
  annule donc tous les liens envoyés ; la ligne du compte est verrouillée
  pendant l'opération pour qu'un lien ne serve pas deux fois en parallèle.
- **Pas d'énumération** : `POST /api/auth/password-reset/` répond toujours la
  même chose. La recherche du compte, l'audit et l'envoi se font dans un fil
  séparé (`apps.core.background`) : la requête elle-même fait un travail
  identique que le compte existe ou non.
- Limites : 30/min par IP et 5/heure par adresse visée, connue ou non.
- Les liens et adresses ne sont jamais journalisés : en cas d'échec d'envoi,
  seul le type de l'erreur l'est.
- Désactiver un compte ou une école révoque ses refresh tokens.

## 5. Audit et journalisation

- `apps.core.audit.record_audit(request, action, ...)` écrit dans
  `core.AuditLog` (immuable : ni modification ni suppression possible,
  voir le modèle). Utilisé pour les connexions réussies, déconnexions,
  changements de mot de passe, verrouillages, accès `SUPER_ADMIN` à une
  école, bootstrap du superadmin, téléchargements de reçus et de bulletins.
- Les tentatives échouées (mauvais mot de passe, compte inconnu) vont dans
  le logger `security`, **jamais** dans `AuditLog` (on ne sait pas toujours
  à quel utilisateur réel elles correspondent) — et l'email y est
  systématiquement masqué (`apps.core.audit.mask_email`, ex.
  `j******n@example.com`).
- **Jamais** de mot de passe, jeton ou cookie dans un log ou dans
  `AuditLog.metadata`. `apps.core.redaction` masque ce qui échapperait au code,
  dans les journaux comme dans Sentry ([`observabilite.md`](observabilite.md)).
- Suppressions, changements de rôle, paiements et salaires sont tous audités
  ([`recette-backend.md`](recette-backend.md), critère SEC-02).
- Piège de `logging` à connaître : les clés `extra={...}` d'un appel de
  logger ne doivent jamais recouper les attributs réservés de
  `logging.LogRecord` (`created`, `message`, `name`, `args`...), sous peine
  de `KeyError` au moment même de journaliser l'évènement. C'est le bug
  corrigé dans `bootstrap_superadmin` (clé `created` → renommée
  `account_created`) ; `apps.core.logging.JSONFormatter` documente la
  liste complète des attributs réservés.

## 6. Durcissement général

- `DEFAULT_PERMISSION_CLASSES = [IsAuthenticated, SchoolIsActive]` : échec
  fermé par défaut. Les routes publiques sont listées, avec leur motif, dans
  `apps/core/route_inventory.py` ; [`routes.md`](routes.md) donne les droits
  de toutes les autres. `tests/core/test_routes.py` échoue si une route est
  ajoutée sans permission ou sans mise à jour de l'inventaire.
- Gestionnaire d'exceptions DRF (`apps.core.exceptions.exception_handler`) :
  toute exception imprévue devient une 500 générique côté client, journalisée
  côté serveur avec sa trace complète.
- En-têtes : HSTS, `X-Content-Type-Options: nosniff`, `X-Frame-Options:
  DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy` restrictive,
  CSP `default-src 'none'` sur les routes `/api/*` (une API ne sert jamais
  de HTML interactif).
- Admin Django désactivé en production (`ADMIN_ENABLED`), schéma OpenAPI
  (`drf-spectacular`) monté uniquement si `DEBUG=True`.
- `config.settings.prod` **échoue au chargement** (`ImproperlyConfigured`,
  donc au tout premier `manage.py`/démarrage gunicorn) si : `DEBUG=True`,
  `CORS_ALLOWED_ORIGINS` vide ou `*`, `JWT_SIGNING_KEY` ou `RECEIPT_SIGNING_KEY` absente/trop
  courte/égale à `SECRET_KEY`, ou cookies non sécurisés sans
  `AUTH_COOKIE_ALLOW_INSECURE=True` explicite.

### Exception temporaire de `pip-audit`

| Faille | Paquet | Motif | À retirer |
|---|---|---|---|
| `CVE-2026-137940` (`GHSA-rr9w-vmjp-9cg9`) | `Pillow` 13.0 | Aucune version corrigée au 24/12/2026. La faille est dans `ImageMath` (division et modulo) ; le backend n'utilise Pillow que par les `ImageField` et pour ré-encoder les photos des élèves et les images de l'école (décodeurs PNG et JPEG seulement, sans `ImageMath`) ; ReportLab n'utilise pas `ImageMath` non plus. | Dès qu'une version corrigée est publiée : mettre Pillow à jour dans `requirements/base.txt` et supprimer `--ignore-vuln` de `.github/workflows/backend.yml`. |

Seule cette faille est ignorée : toute autre vulnérabilité continue de bloquer la CI. Tant que l'exception existe, ne pas utiliser `PIL.ImageMath`.

### Documents importés par les écoles (`SCRUM-44`)

Un modèle peut être un bulletin déjà rempli, donc porter **les données d'un vrai enfant**.

- Le PDF est lu par `pypdfium2` (moteur de Chrome) puis abandonné ; seule une image redessinée est gardée. À tenir à jour comme Pillow.
- Contenu contrôlé, pas le nom du fichier : 4 Mo, une ou deux pages.
- L'image importée est réservée à la direction de l'école (`404` pour les autres écoles, RLS comprise).
- Les endroits effacés le sont dans l'image imprimée elle-même. **L'école doit effacer chaque ancienne information** : l'application ne les reconnaît pas toute seule. L'exemple permet de vérifier avant la mise en service.

### Tableaux d'honneur (`SCRUM-45`)

- Le motif d'un retrait concerne un enfant : seule la direction le lit. Ni le parent ni l'enseignant ne savent qu'il y a eu un retrait.
- Chaque retrait, remise, impression et changement de réglage est au journal de l'école.

### Pointage (`SCRUM-50`)

- Le QR ne contient qu'un code tiré au hasard (122 bits). Il n'ouvre rien seul : il faut aussi le compte de l'enseignant et son téléphone lié. **Une photo de l'affiche permet de pointer de loin** : la direction voit l'heure et peut renouveler le QR, mais rien ne prouve la présence dans la salle.
- Cookie `edumanage_phone` : `HttpOnly`, `SameSite`, limité à `/api/check-ins/`. La base n'en garde que l'empreinte ; volée, elle ne permet pas de pointer.
- Effacer les cookies du téléphone oblige la direction à le délier. C'est voulu : sinon un collègue pourrait se faire passer pour un nouveau téléphone.
- L'heure est celle du serveur, sauf sans réseau (voir ci-dessous).
- Le motif d'une correction n'est pas copié dans le journal d'audit : il peut parler de la santé de l'enseignant.
- La caméra n'est autorisée que pour le site lui-même (`camera=(self)`) ; les images ne quittent pas le téléphone.

### Cartes à scanner et travail sans réseau (`SCRUM-51`)

- Le QR d'une carte ne contient qu'un code tiré au hasard. Il n'ouvre rien, et ne dit rien sur l'élève à qui le lit.
- **Un élève peut présenter la carte d'un camarade.** La photo et le nom affichés à chaque scan servent à le voir.
- Le téléphone de l'enseignant garde les noms, les photos et les codes de carte de ses classes, dans la base locale du navigateur, sans chiffrement propre à EduManage. Ils sont effacés à la déconnexion ou après sept jours. **Un téléphone perdu doit être verrouillé par un code.** Seuls les élèves de ses cours y sont.
- Une écriture commencée avant une déconnexion est abandonnée : rien ne revient après l'effacement.
- **Sans réseau, l'heure vient du téléphone.** L'application la corrige avec la dernière heure du serveur, et signale une horloge décalée de plus de 5 minutes ou un envoi après 48 h. Quelqu'un qui règle son horloge avant le geste et la remet juste avant l'envoi n'est pas détecté : la direction garde la possibilité de corriger.

### Heures et paie (`SCRUM-53`)

- La caisse lit les heures ; seule la direction de l'école décide, **pas le super administrateur**. L'enseignant ne lit que les siennes, sans savoir qui a décidé.
- Une décision et un paiement verrouillent l'école : une heure ne peut pas changer pendant qu'on la paie.
- Le journal d'audit note chaque décision, sans montant ni motif.

### Contrôles et alertes (`SCRUM-52`)

- **Un écran verrouillé se lit sans code.** Le prénom de l'enfant s'y affiche au départ, choix du porteur du projet ; le parent peut préférer un message discret, appareil par appareil. Aucun motif, aucune note, aucun montant n'est envoyé.
- Le message est chiffré pour le téléphone : le service du navigateur (Google, Apple, Mozilla ou Microsoft) l'achemine sans pouvoir le lire. Il connaît en revanche l'adresse d'envoi et l'heure.
- Le serveur n'écrit qu'aux adresses de ces quatre services, sans suivre de redirection : une fausse adresse ne permet pas d'atteindre le réseau interne.
- `PUSH_PRIVATE_KEY` signe les envois. La changer oblige chaque parent à réactiver ses alertes. L'adresse d'envoi n'est jamais renvoyée par l'API.
- Se déconnecter arrête les alertes de l'appareil : le suivant ne reçoit pas les messages d'une autre famille. Une session qui expire ne les arrête pas.
- Le commentaire d'un constat n'est pas copié dans le journal d'audit.

## 7. Ce qui reste à faire

- **Double authentification** : non prévue par les tickets actuels.
- **Row-Level Security** : prête et testée, à activer sur le serveur ([`rls.md`](rls.md)).
- **Secrets** : aucun outil ne surveille le dépôt en CI. Recherche locale du 26/12/2026 (`detect-secrets` sur les fichiers, formats de clés connus sur 60 jours d'historique) : aucun secret réel, seulement des exemples, des valeurs de CI et les comptes de démonstration.
