"""
Réglages Django communs à tous les environnements.

Toute valeur sensible ou dépendante de l'environnement (secrets, hôtes,
base de données, CORS...) est lue depuis les variables d'environnement
via django-environ. Aucune valeur par défaut « permissive » n'est fournie
ici pour la production : chaque environnement (dev/prod/test) surcharge
ce qu'il faut.
"""

from datetime import timedelta
from pathlib import Path

import environ

from config.databases import CACHE_ALIAS, build_databases

BASE_DIR = Path(__file__).resolve().parent.parent.parent

env = environ.Env(
    DEBUG=(bool, False),
)

# Lit backend/.env si présent (en local sans Docker). Dans Docker, les
# variables sont injectées directement par docker-compose / .env.
environ.Env.read_env(BASE_DIR / ".env")

SECRET_KEY = env("SECRET_KEY", default="changeme-override-in-env")
DEBUG = env.bool("DEBUG", default=False)
ALLOWED_HOSTS = env.list("ALLOWED_HOSTS", default=[])

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "django.contrib.postgres",
    # Tiers
    "rest_framework",
    "rest_framework_simplejwt.token_blacklist",
    "corsheaders",
    "axes",
    "drf_spectacular",
    "django_filters",
    # Apps internes du projet École
    "apps.tenants",
    "apps.accounts",
    "apps.academics",
    "apps.grades",
    "apps.finance",
    "apps.scheduling",
    "apps.attendance",
    "apps.checkins",
    "apps.badges",
    "apps.reports",
    "apps.communications",
    "apps.alerts",
    "apps.checks",
    "apps.dashboards",
    "apps.consents",
    "apps.platform",
    "apps.core",
]

AUTH_USER_MODEL = "accounts.User"

MIDDLEWARE = [
    "apps.core.request_log.RequestLogMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "axes.middleware.AxesMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    "apps.core.middleware.SecurityHeadersMiddleware",
    "apps.platform.middleware.UsageMiddleware",
    "apps.core.middleware.TenantIsolationMiddleware",
]

ROOT_URLCONF = "config.urls"

# Compteurs du tableau de bord d'EduManage (`apps.platform.usage`).
USAGE_TRACKING = env.bool("USAGE_TRACKING", default=True)

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.debug",
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

# ---------------------------------------------------------------------------
# Base de données
# ---------------------------------------------------------------------------
# Row-Level Security : voir docs/rls.md avant d'activer.
RLS_ENFORCED = env.bool("RLS_ENFORCED", default=False)
DATABASES = build_databases(env, rls_enforced=RLS_ENFORCED)
DATABASE_ROUTERS = ["config.databases.CacheRouter"] if CACHE_ALIAS in DATABASES else []

# ---------------------------------------------------------------------------
# Authentification Django (axes en premier : voir docs/securite.md)
# ---------------------------------------------------------------------------
AUTHENTICATION_BACKENDS = [
    "axes.backends.AxesBackend",
    "django.contrib.auth.backends.ModelBackend",
]

# ---------------------------------------------------------------------------
# Validation des mots de passe
# ---------------------------------------------------------------------------
# Hachage : Argon2 en premier (nouveaux mots de passe), BCryptSHA256 en
# second pour accepter la vérification de hash bcrypt existants. Les
# hashers Django "legacy" (PBKDF2, etc.) sont volontairement absents : ce
# produit n'a jamais eu d'autre hasher en production.
PASSWORD_HASHERS = [
    "django.contrib.auth.hashers.Argon2PasswordHasher",
    "django.contrib.auth.hashers.BCryptSHA256PasswordHasher",
]

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {
        "NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
        "OPTIONS": {"min_length": 12},
    },
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

# ---------------------------------------------------------------------------
# Internationalisation
# ---------------------------------------------------------------------------
LANGUAGE_CODE = "fr-fr"
TIME_ZONE = "Africa/Douala"
USE_I18N = True
USE_TZ = True

# ---------------------------------------------------------------------------
# Fichiers statiques
# ---------------------------------------------------------------------------
STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
STATICFILES_STORAGE = "whitenoise.storage.CompressedManifestStaticFilesStorage"

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# Interface d'administration Django : désactivée en production (prod.py).
ADMIN_ENABLED = True

# ---------------------------------------------------------------------------
# Cache partagé (throttling DRF) — base de données pour être partagé entre
# tous les workers gunicorn sans dépendance supplémentaire (Redis...).
# Nécessite `python manage.py createcachetable` (voir README).
# ---------------------------------------------------------------------------
CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.db.DatabaseCache",
        "LOCATION": "django_cache",
    }
}

# ---------------------------------------------------------------------------
# Django REST Framework
# ---------------------------------------------------------------------------
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": ("apps.accounts.authentication.TenantJWTAuthentication",),
    # Échec fermé par défaut : voir apps.accounts.permissions.HasFeatureAccess
    # et apps.core.tenancy.SchoolIsActive. Les seules routes publiques sont
    # health/login/refresh (authentication_classes/permission_classes vides
    # explicitement déclarés sur ces vues).
    "DEFAULT_PERMISSION_CLASSES": (
        "rest_framework.permissions.IsAuthenticated",
        "apps.core.tenancy.SchoolIsActive",
    ),
    "DEFAULT_THROTTLE_CLASSES": (
        "rest_framework.throttling.ScopedRateThrottle",
        "rest_framework.throttling.AnonRateThrottle",
        "rest_framework.throttling.UserRateThrottle",
    ),
    "DEFAULT_THROTTLE_RATES": {
        # Par adresse IP, donc larges : toute une école, ou les abonnés d'un opérateur
        # mobile, partagent la même. Une limite basse les déconnecterait ensemble.
        "anon": "600/min",
        "login": "60/min",
        "refresh": "600/min",
        # Par compte visé, d'où que vienne la demande.
        "login_email": "10/min",
        "user": "120/min",
        # Une page de liste peut afficher cent photos.
        "student_photo": "600/min",
        # Demandes d'un parent à l'école.
        "support_request": "5/hour",
        "support_message": "20/hour",
        # Message d'essai envoyé à un téléphone.
        "alert_test": "10/hour",
        "password_reset": "30/min",
        "password_reset_email": "5/hour",
        "password_reset_confirm": "30/min",
    },
    # Nombre de proxys en amont de l'application (load balancer...) : utilisé
    # pour déterminer la vraie IP cliente depuis X-Forwarded-For.
    "NUM_PROXIES": env.int("NUM_PROXIES", default=0),
    "DEFAULT_FILTER_BACKENDS": (
        "django_filters.rest_framework.DjangoFilterBackend",
        "rest_framework.filters.SearchFilter",
        "rest_framework.filters.OrderingFilter",
    ),
    "EXCEPTION_HANDLER": "apps.core.exceptions.exception_handler",
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
}

SPECTACULAR_SETTINGS = {
    # Un seul nom pour ces choix, présents sous `section` et `language_section`.
    "ENUM_NAME_OVERRIDES": {
        "ZoneKeyEnum": "apps.reports.zones.ZoneKey",
        "HonorPeriodEnum": "apps.grades.models.HonorPeriod",
        "MarkColumnEnum": "apps.reports.zones.MarkColumn",
        "TemplateSideEnum": "apps.reports.models.TemplatePage.Side",
        "DocumentKindEnum": "apps.reports.models.DocumentTemplate.Kind",
        "RoleEnum": "apps.accounts.models.User.Role",
        "SpaceEnum": "apps.accounts.models.SPACE_CHOICES",
        "WorkRoleEnum": "apps.accounts.models.WORK_ROLE_CHOICES",
        "LanguageSectionEnum": "apps.academics.models.LanguageSection",
        "WorkflowStatusEnum": "apps.grades.models.WorkflowStatus",
        "GradeProgressStatusEnum": "apps.dashboards.api.admin_queries.PROGRESS_STATUSES",
        "TuitionStatusEnum": "apps.finance.dues.TUITION_STATUSES",
        "PaymentStatusEnum": "apps.finance.models.Payment.Status",
        "ExportStatusEnum": "apps.reports.models.ExportStatus",
        "PaymentMethodEnum": "apps.tenants.models.PaymentMethod",
        "NoticeStatusEnum": "apps.communications.models.NoticeStatus",
        "SupportStatusEnum": "apps.communications.models.SupportRequest.Status",
        "ModuleEnum": "apps.platform.modules.Module",
        "LessonStatusEnum": "apps.scheduling.weeks.STATUSES",
        "FindingKindEnum": "apps.checks.models.FindingKind",
        "FindingSubjectEnum": "apps.checks.api.serializers.FindingSubject",
        "DoubtEnum": "apps.attendance.models.Doubt",
        "ArrivalEnum": "apps.checkins.models.Arrival",
        "ArrivalStateEnum": "apps.checkins.shifts.STATES",
        "RollCallModeEnum": "apps.tenants.presence_settings.RollCallMode",
        "MarkEnum": "apps.attendance.models.Mark",
        "AbsenceStateEnum": "apps.attendance.summary.STATES",
        "JustificationStatusEnum": "apps.attendance.models.Justification.Status",
    },
    "TITLE": "EduManage API",
    "DESCRIPTION": "API de gestion d'écoles primaires privées (multi-tenant).",
    "VERSION": "1.0.0",
    "SERVE_INCLUDE_SCHEMA": False,
    "POSTPROCESSING_HOOKS": [
        "drf_spectacular.hooks.postprocess_schema_enums",
        "apps.core.openapi.complete_schema",
    ],
}

# ---------------------------------------------------------------------------
# Simple JWT
# ---------------------------------------------------------------------------
# Durées pilotées par variables d'environnement (cahier des charges : accès
# courte durée, session considérée expirée après 8h d'inactivité — implémenté
# par la rotation du refresh qui redonne `JWT_REFRESH_HOURS` à chaque usage).
JWT_ACCESS_MINUTES = env.int("JWT_ACCESS_MINUTES", default=10)
JWT_REFRESH_HOURS = env.int("JWT_REFRESH_HOURS", default=8)

# Clé de signature DÉDIÉE aux JWT, distincte de SECRET_KEY. En dev, une
# valeur par défaut est fournie pour ne pas bloquer le premier démarrage ;
# `prod.py` refuse de démarrer si elle n'a pas été explicitement définie,
# si elle est trop courte, ou si elle est identique à SECRET_KEY.
JWT_SIGNING_KEY = env(
    "JWT_SIGNING_KEY",
    default="dev-only-jwt-signing-key-change-me-32chars+",
)
# Clé du code d'intégrité des reçus, DÉDIÉE elle aussi. En changer rend
# invérifiables tous les reçus déjà remis : ne pas la faire tourner.
RECEIPT_SIGNING_KEY = env(
    "RECEIPT_SIGNING_KEY",
    default="dev-only-receipt-signing-key-change-me-32chars+",
)
# Clé des alertes sur les téléphones (docs/api-contracts/alerts.md). Vide : pas d'alerte.
# En changer désactive les alertes de tous les téléphones : ne pas la faire tourner.
PUSH_PRIVATE_KEY = env("PUSH_PRIVATE_KEY", default="")
JWT_ISSUER = env("JWT_ISSUER", default="edumanage-api")
JWT_AUDIENCE = env("JWT_AUDIENCE", default="edumanage-frontend")

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=JWT_ACCESS_MINUTES),
    "REFRESH_TOKEN_LIFETIME": timedelta(hours=JWT_REFRESH_HOURS),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    "UPDATE_LAST_LOGIN": False,
    "ALGORITHM": "HS256",
    "SIGNING_KEY": JWT_SIGNING_KEY,
    "ISSUER": JWT_ISSUER,
    "AUDIENCE": JWT_AUDIENCE,
    "AUTH_HEADER_TYPES": ("Bearer",),
    # Identifiants UUID : le claim est systématiquement transmis comme
    # chaîne (voir apps.accounts.tokens) car un UUID n'est pas sérialisable
    # JSON tel quel.
    "USER_ID_FIELD": "id",
    "USER_ID_CLAIM": "user_id",
}

# ---------------------------------------------------------------------------
# Cookie du refresh token (jamais le JSON de réponse)
# ---------------------------------------------------------------------------
AUTH_COOKIE_NAME = "edumanage_refresh"
AUTH_COOKIE_PATH = "/api/auth/"
AUTH_COOKIE_DOMAIN = env("AUTH_COOKIE_DOMAIN", default=None)
# "Lax"/"Strict" en topologie recommandée (même domaine racine que le
# frontend) ; "None" uniquement documenté comme option pour une topologie
# cross-site (voir README « Topologie de déploiement »).
AUTH_COOKIE_SAMESITE = env("AUTH_COOKIE_SAMESITE", default="Lax")
AUTH_COOKIE_SECURE = env.bool("AUTH_COOKIE_SECURE", default=True)

# ---------------------------------------------------------------------------
# CORS
# ---------------------------------------------------------------------------
CORS_ALLOWED_ORIGINS = env.list("CORS_ALLOWED_ORIGINS", default=[])
CORS_ALLOW_CREDENTIALS = True
# Nom des fichiers téléchargés et identifiant de requête, lisibles par l'interface.
CORS_EXPOSE_HEADERS = ["Content-Disposition", "X-Request-ID"]
CORS_ALLOW_HEADERS = [
    "accept",
    "accept-encoding",
    "authorization",
    "content-type",
    "dnt",
    # Sans lui, le navigateur bloque les paiements et les notes hors connexion.
    "idempotency-key",
    "origin",
    "user-agent",
    "x-csrftoken",
    "x-request-id",
    "x-requested-with",
    "x-school-id",
    "x-space",
]

# ---------------------------------------------------------------------------
# django-axes : verrouillage par couple (identifiant, IP)
# ---------------------------------------------------------------------------
AXES_FAILURE_LIMIT = 5
AXES_COOLOFF_TIME = timedelta(minutes=15)
AXES_LOCKOUT_PARAMETERS = [["username", "ip_address"]]
AXES_RESET_ON_SUCCESS = True
AXES_HANDLER = "axes.handlers.database.AxesDatabaseHandler"
AXES_HTTP_RESPONSE_CODE = 429
# Le journal `AccessLog` d'axes force la création d'une session Django (pour
# pouvoir corréler connexion/déconnexion par session) : inutile et indésirable
# pour une API JWT sans état. `AccessAttempt`/le verrouillage n'en dépendent pas.
AXES_DISABLE_ACCESS_LOG = True
# Le champ "username" transmis aux vérifications d'axes est l'email.
AXES_USERNAME_FORM_FIELD = "email"
NUM_PROXIES = env.int("NUM_PROXIES", default=0)
AXES_IPWARE_PROXY_COUNT = NUM_PROXIES or None

# ---------------------------------------------------------------------------
# Super administrateur de départ (voir apps.accounts.management.commands)
# ---------------------------------------------------------------------------
SUPERADMIN_EMAIL = env("SUPERADMIN_EMAIL", default="")
SUPERADMIN_PASSWORD = env("SUPERADMIN_PASSWORD", default="")
SUPERADMIN_NOM = env("SUPERADMIN_NOM", default="Administrateur")
SUPERADMIN_PRENOM = env("SUPERADMIN_PRENOM", default="Super")

# ---------------------------------------------------------------------------
# E-mails : invitations et mot de passe oublié (voir docs/api-tenants-users.md)
# ---------------------------------------------------------------------------
EMAIL_SMTP_BACKEND = "django.core.mail.backends.smtp.EmailBackend"


def build_mailers(backend):
    """`MAILERS` de Django 6.1 ; les options SMTP n'ont de sens que pour SMTP."""
    options = {}
    if backend == EMAIL_SMTP_BACKEND:
        options = {
            "host": env("EMAIL_HOST", default="localhost"),
            "port": env.int("EMAIL_PORT", default=587),
            "username": env("EMAIL_HOST_USER", default=""),
            "password": env("EMAIL_HOST_PASSWORD", default=""),
            "use_tls": env.bool("EMAIL_USE_TLS", default=True),
            "use_ssl": env.bool("EMAIL_USE_SSL", default=False),
            "timeout": 10,
        }
    return {"default": {"BACKEND": backend, "OPTIONS": options}}


EMAIL_BACKEND_PATH = env("EMAIL_BACKEND", default=EMAIL_SMTP_BACKEND)
MAILERS = build_mailers(EMAIL_BACKEND_PATH)
DEFAULT_FROM_EMAIL = env("DEFAULT_FROM_EMAIL", default="EduManage <ne-pas-repondre@localhost>")

# Adresse du frontend placée dans les liens envoyés (sans « / » final).
FRONTEND_BASE_URL = env("FRONTEND_BASE_URL", default="http://localhost:3000").rstrip("/")

INVITATION_TIMEOUT = env.int("INVITATION_TIMEOUT_HOURS", default=72) * 60 * 60
PASSWORD_RESET_TIMEOUT = env.int("PASSWORD_RESET_TIMEOUT_HOURS", default=1) * 60 * 60

# `True` : exécute immédiatement les travaux d'arrière-plan (tests seulement).
BACKGROUND_TASKS_EAGER = False

# ---------------------------------------------------------------------------
# Journalisation
# ---------------------------------------------------------------------------
# "security" : évènements d'authentification/autorisation (jamais de secret,
# token ou mot de passe — voir apps.core.audit). JSON uniquement en
# production (surchargé dans prod.py) ; format lisible ailleurs.
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "console": {"format": "%(asctime)s %(levelname)s %(name)s %(message)s"},
        "json": {"()": "apps.core.logging.JSONFormatter"},
    },
    "filters": {"request_context": {"()": "apps.core.request_log.RequestContextFilter"}},
    "handlers": {
        "console": {
            "class": "logging.StreamHandler",
            "formatter": "console",
            "filters": ["request_context"],
        },
    },
    "loggers": {
        "django": {"handlers": ["console"], "level": "INFO", "propagate": False},
        # Les refus (4xx) sont déjà dans "request", avec leur durée.
        "django.request": {"handlers": ["console"], "level": "ERROR", "propagate": False},
        "request": {"handlers": ["console"], "level": "INFO", "propagate": False},
        "security": {"handlers": ["console"], "level": "INFO", "propagate": False},
    },
    "root": {"handlers": ["console"], "level": "WARNING"},
}
