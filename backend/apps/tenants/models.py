"""École (tenant) et ses réglages : chaque école est un client isolé du SaaS.

Les quotas associés aux formules (`plan`) seront appliqués par des services
applicatifs ultérieurement ; ce ticket ne pose que la structure de données.
"""

from datetime import time
from decimal import Decimal

from django.contrib.postgres.fields import ArrayField
from django.core.validators import MaxValueValidator, MinValueValidator, RegexValidator
from django.db import models
from django.db.models import Q

from apps.accounts.models import phone_validator
from apps.core.models import MAX_STORED_IMAGE_BYTES, TenantModel, TimeStampedModel

from .validators import MAX_GRADE, validate_appreciation_bands


class School(TimeStampedModel):
    class Plan(models.TextChoices):
        STARTER = "STARTER", "Starter"
        STANDARD = "STANDARD", "Standard"
        PREMIUM = "PREMIUM", "Premium"

    name = models.CharField("nom", max_length=200)
    city = models.CharField("ville", max_length=100)
    logo = models.ImageField("logo", upload_to="schools/logos/", blank=True, null=True)
    plan = models.CharField("formule", max_length=20, choices=Plan.choices, default=Plan.STARTER)
    currency = models.CharField("devise", max_length=3, default="XAF")
    timezone = models.CharField("fuseau horaire", max_length=50, default="Africa/Douala")
    is_active = models.BooleanField("active", default=True)

    class Meta:
        verbose_name = "école"
        verbose_name_plural = "écoles"
        ordering = ["name"]

    def __str__(self):
        return self.name


class PaymentMethod(models.TextChoices):
    CASH = "CASH", "Espèces"
    MOBILE_MONEY = "MOBILE_MONEY", "Mobile Money"
    BANK_TRANSFER = "BANK_TRANSFER", "Virement bancaire"
    CHECK = "CHECK", "Chèque"


def default_payment_methods() -> list:
    return list(PaymentMethod.values)


def default_appreciation_bands() -> list:
    return [
        {"min": 16, "label": "Excellent"},
        {"min": 14, "label": "Très bien"},
        {"min": 12, "label": "Bien"},
        {"min": 10, "label": "Assez bien"},
        {"min": 8, "label": "Passable"},
        {"min": 0, "label": "Insuffisant"},
    ]


class HonorRollFrequency(models.TextChoices):
    SEQUENCE = "SEQUENCE", "Chaque séquence"
    TRIMESTER = "TRIMESTER", "Chaque trimestre"
    YEAR = "YEAR", "Une fois par an"


class RollCallMode(models.TextChoices):
    HALF_DAY = "HALF_DAY", "Matin et après-midi"
    LESSON = "LESSON", "À chaque cours"


class SchoolSettings(TenantModel):
    """Règles choisies par la direction ; une école sans ligne suit les défauts.

    À lire avec `apps.tenants.school_settings.get_school_settings`, jamais
    directement : la ligne peut ne pas exister.
    """

    MAX_CLASS_CAPACITY = 32767
    MAX_GRACE_DAYS = 60
    MAX_LATE_MINUTES = 60

    GRADE_STEPS = [
        (Decimal("0.25"), "Quart de point"),
        (Decimal("0.5"), "Demi-point"),
        (Decimal("1"), "Point entier"),
    ]

    school = models.OneToOneField(
        School, verbose_name="école", on_delete=models.PROTECT, related_name="settings"
    )

    address = models.CharField("adresse", max_length=200, blank=True)
    phone = models.CharField("téléphone", max_length=20, blank=True, validators=[phone_validator])
    email = models.EmailField("adresse e-mail", max_length=254, blank=True)
    head_name = models.CharField("nom du responsable", max_length=100, blank=True)
    head_title = models.CharField(
        "fonction du responsable", max_length=50, blank=True, default="Directeur"
    )

    default_class_capacity = models.PositiveSmallIntegerField(
        "capacité proposée pour une classe",
        null=True,
        blank=True,
        validators=[MinValueValidator(1), MaxValueValidator(MAX_CLASS_CAPACITY)],
    )

    pass_threshold = models.DecimalField(
        "note de passage",
        max_digits=4,
        decimal_places=2,
        default=Decimal("10"),
        validators=[MinValueValidator(0), MaxValueValidator(MAX_GRADE)],
    )
    grade_step = models.DecimalField(
        "précision des notes",
        max_digits=3,
        decimal_places=2,
        choices=GRADE_STEPS,
        default=Decimal("0.25"),
    )
    appreciation_bands = models.JSONField(
        "barème des appréciations",
        default=default_appreciation_bands,
        validators=[validate_appreciation_bands],
    )

    accepted_payment_methods = ArrayField(
        models.CharField(max_length=20, choices=PaymentMethod.choices),
        verbose_name="modes de paiement acceptés",
        default=default_payment_methods,
    )
    overdue_grace_days = models.PositiveSmallIntegerField(
        "délai de grâce (jours)", default=0, validators=[MaxValueValidator(MAX_GRACE_DAYS)]
    )
    receipt_footer = models.CharField("bas de page des reçus", max_length=200, blank=True)

    parents_see_rank = models.BooleanField("les parents voient le rang", default=True)
    parents_see_class_average = models.BooleanField(
        "les parents voient la moyenne de la classe", default=True
    )
    parents_can_write = models.BooleanField("les parents peuvent écrire à l'école", default=True)

    honor_roll_frequency = models.CharField(
        "remise des tableaux d'honneur",
        max_length=9,
        choices=HonorRollFrequency.choices,
        default=HonorRollFrequency.TRIMESTER,
        db_default="TRIMESTER",
    )
    honor_roll_min_average = models.DecimalField(
        "moyenne minimale du tableau d'honneur",
        max_digits=4,
        decimal_places=2,
        default=Decimal("14"),
        db_default=Decimal("14"),
        validators=[MinValueValidator(0), MaxValueValidator(MAX_GRADE)],
    )

    # Chiffres de 1 (lundi) à 7 (dimanche), dans l'ordre.
    school_days = models.CharField(
        "jours de cours",
        max_length=7,
        default="12345",
        db_default="12345",
        validators=[RegexValidator(r"^(?=.)1?2?3?4?5?6?7?$")],
    )

    roll_call_mode = models.CharField(
        "quand faire l'appel",
        max_length=8,
        choices=RollCallMode.choices,
        default=RollCallMode.HALF_DAY,
        db_default="HALF_DAY",
    )
    afternoon_starts_at = models.TimeField(
        "début de l'après-midi", default=time(12), db_default=time(12)
    )
    late_after_minutes = models.PositiveSmallIntegerField(
        "en retard à partir de (minutes)",
        default=10,
        db_default=10,
        validators=[MinValueValidator(1), MaxValueValidator(MAX_LATE_MINUTES)],
    )

    class Meta:
        verbose_name = "réglages d'une école"
        verbose_name_plural = "réglages des écoles"
        constraints = [
            models.CheckConstraint(
                condition=Q(default_class_capacity__isnull=True) | Q(default_class_capacity__gte=1),
                name="settings_capacity_positive",
            ),
            models.CheckConstraint(
                condition=Q(pass_threshold__gte=0, pass_threshold__lte=20),
                name="settings_pass_threshold_range",
            ),
            models.CheckConstraint(
                condition=Q(honor_roll_min_average__gte=0, honor_roll_min_average__lte=20),
                name="settings_honor_roll_range",
            ),
            models.CheckConstraint(
                condition=Q(grade_step__in=[Decimal("0.25"), Decimal("0.5"), Decimal("1")]),
                name="settings_grade_step_allowed",
            ),
            models.CheckConstraint(
                condition=Q(appreciation_bands__contains=[{"min": 0}]),
                name="settings_bands_cover_zero",
            ),
            models.CheckConstraint(
                condition=Q(
                    accepted_payment_methods__len__gte=1,
                    accepted_payment_methods__contained_by=[
                        "CASH",
                        "MOBILE_MONEY",
                        "BANK_TRANSFER",
                        "CHECK",
                    ],
                ),
                name="settings_payment_methods_allowed",
            ),
            models.CheckConstraint(
                condition=Q(overdue_grace_days__lte=60), name="settings_grace_days_max"
            ),
            models.CheckConstraint(
                condition=Q(late_after_minutes__gte=1, late_after_minutes__lte=60),
                name="settings_late_minutes_range",
            ),
        ]

    def __str__(self):
        return f"Réglages – {self.school}"


class SchoolImage(TenantModel):
    """Logo, cachet ou signature, ré-encodé et stocké en base comme les photos.

    À lire et écrire avec `apps.tenants.identity`.
    """

    class Kind(models.TextChoices):
        LOGO = "logo", "Logo"
        STAMP = "stamp", "Cachet"
        SIGNATURE = "signature", "Signature du responsable"

    kind = models.CharField("type", max_length=10, choices=Kind.choices)
    data = models.BinaryField("image")
    content_type = models.CharField("type de contenu", max_length=20)
    byte_size = models.PositiveIntegerField("taille en octets")
    sha256 = models.CharField("empreinte SHA-256", max_length=64)

    class Meta:
        verbose_name = "image d'une école"
        verbose_name_plural = "images des écoles"
        constraints = [
            models.UniqueConstraint(fields=["school", "kind"], name="schoolimage_kind_unique"),
            models.CheckConstraint(
                condition=Q(byte_size__gte=1, byte_size__lte=MAX_STORED_IMAGE_BYTES),
                name="schoolimage_byte_size_range",
            ),
        ]

    def __str__(self):
        return f"{self.get_kind_display()} – {self.school}"
