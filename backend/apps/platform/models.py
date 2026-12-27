"""Données d'EduManage lui-même : éditeur du site, licences et mesure d'usage."""

from django.conf import settings
from django.contrib.postgres.fields import ArrayField
from django.db import models
from django.db.models import Q
from django.db.models.functions import Lower

from apps.accounts.models import SPACE_CHOICES, phone_validator
from apps.core.models import TimeStampedModel

from .modules import Module


class Publisher(models.Model):
    """Éditeur du site, une seule fiche. À lire avec `apps.platform.publisher.get_publisher`."""

    ONLY_ID = 1

    id = models.PositiveSmallIntegerField(primary_key=True, default=ONLY_ID, editable=False)
    name = models.CharField("nom", max_length=150, blank=True)
    legal_form = models.CharField("forme juridique", max_length=100, blank=True)
    address = models.CharField("adresse", max_length=200, blank=True)
    city = models.CharField("ville", max_length=100, blank=True)
    country = models.CharField("pays", max_length=100, blank=True)
    trade_register = models.CharField("registre du commerce", max_length=50, blank=True)
    tax_id = models.CharField("numéro fiscal", max_length=50, blank=True)
    publication_director = models.CharField(
        "directeur de la publication", max_length=150, blank=True
    )
    contact_email = models.EmailField("adresse de contact", max_length=254, blank=True)
    phone = models.CharField("téléphone", max_length=20, blank=True, validators=[phone_validator])
    host = models.CharField("hébergeur", max_length=300, blank=True)
    updated_at = models.DateTimeField("modifié le", auto_now=True)

    class Meta:
        verbose_name = "éditeur du site"
        verbose_name_plural = "éditeur du site"
        constraints = [models.CheckConstraint(condition=Q(id=1), name="publisher_only_one")]

    def __str__(self):
        return self.name or "Éditeur à compléter"


class Licence(TimeStampedModel):
    """Offre composée par le super administrateur. Aucun effet sur les écoles pour l'instant :
    leurs limites restent dans `apps.tenants.plans`."""

    name = models.CharField("nom", max_length=60)
    modules = ArrayField(
        models.CharField(max_length=30, choices=Module.choices),
        verbose_name="modules",
        default=list,
    )
    includes = models.ManyToManyField(
        "self",
        verbose_name="contient tout de",
        symmetrical=False,
        blank=True,
        related_name="included_in",
    )

    class Meta:
        verbose_name = "licence"
        verbose_name_plural = "licences"
        ordering = ["created_at", "id"]
        constraints = [models.UniqueConstraint(Lower("name"), name="licence_name_unique")]

    def __str__(self):
        return self.name


class UsageCounter(models.Model):
    """Demandes d'une école à un module, par tranche de 4 heures. Aucune personne."""

    school = models.ForeignKey("tenants.School", verbose_name="école", on_delete=models.CASCADE)
    day = models.DateField("jour, à l'heure de l'école")
    slot = models.PositiveSmallIntegerField("tranche de 4 heures, 0 à 5")
    module = models.CharField("module", max_length=30, choices=Module.choices)
    actions = models.PositiveIntegerField("actions", default=0)
    errors = models.PositiveIntegerField("erreurs", default=0)
    # Une case par borne de `usage.RESPONSE_BOUNDS_MS`, et une dernière au-delà.
    responses = ArrayField(models.PositiveIntegerField(), verbose_name="temps de réponse")

    class Meta:
        verbose_name = "compteur d'usage"
        verbose_name_plural = "compteurs d'usage"
        constraints = [
            models.UniqueConstraint(
                fields=["school", "day", "slot", "module"], name="usagecounter_unique"
            ),
            models.CheckConstraint(condition=Q(slot__lte=5), name="usagecounter_slot_range"),
        ]
        indexes = [models.Index(fields=["day"], name="usagecounter_day_idx")]

    def __str__(self):
        return f"{self.school_id} {self.day} {self.module}"


class ActiveDay(models.Model):
    """Un compte s'est servi de l'application ce jour-là, dans ce rôle.

    Sert à compter des personnes différentes. Jamais montré ligne par ligne, et effacé
    après `usage.RETENTION_DAYS`.
    """

    school = models.ForeignKey("tenants.School", verbose_name="école", on_delete=models.CASCADE)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, verbose_name="compte", on_delete=models.CASCADE, related_name="+"
    )
    role = models.CharField("rôle", max_length=20, choices=SPACE_CHOICES)
    day = models.DateField("jour, à l'heure de l'école")

    class Meta:
        verbose_name = "jour d'activité"
        verbose_name_plural = "jours d'activité"
        constraints = [
            models.UniqueConstraint(
                fields=["school", "user", "role", "day"], name="activeday_unique"
            )
        ]
        indexes = [models.Index(fields=["day"], name="activeday_day_idx")]

    def __str__(self):
        return f"{self.school_id} {self.day} {self.role}"
