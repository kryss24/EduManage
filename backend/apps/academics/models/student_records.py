"""Données annexes des élèves : photo et numérotation des matricules."""

from django.db import models
from django.db.models import Q

from apps.core.models import TenantModel

MAX_STORED_PHOTO_BYTES = 60 * 1024


class StudentPhoto(TenantModel):
    """Photo déjà redimensionnée et ré-encodée, stockée en base.

    Le déploiement n'a ni volume de médias ni stockage objet. À lire et écrire
    par `apps.academics.photo_storage`, pour pouvoir en changer plus tard.
    """

    student = models.OneToOneField(
        "Student", verbose_name="élève", on_delete=models.PROTECT, related_name="stored_photo"
    )
    data = models.BinaryField("image")
    content_type = models.CharField("type de contenu", max_length=20)
    byte_size = models.PositiveIntegerField("taille en octets")
    sha256 = models.CharField("empreinte SHA-256", max_length=64)

    class Meta:
        verbose_name = "photo d'élève"
        verbose_name_plural = "photos d'élèves"
        constraints = [
            models.CheckConstraint(
                condition=Q(byte_size__gte=1, byte_size__lte=MAX_STORED_PHOTO_BYTES),
                name="studentphoto_byte_size_range",
            ),
        ]

    def __str__(self):
        return f"Photo de {self.student}"


class MatriculeCounter(TenantModel):
    """Dernier numéro de matricule attribué par une école pour une année."""

    year = models.PositiveSmallIntegerField("année de rentrée")
    last_number = models.PositiveIntegerField("dernier numéro", default=0)

    class Meta:
        verbose_name = "compteur de matricules"
        verbose_name_plural = "compteurs de matricules"
        constraints = [
            models.UniqueConstraint(
                fields=["school", "year"], name="matriculecounter_school_year_unique"
            ),
        ]

    def __str__(self):
        return f"{self.school} {self.year} : {self.last_number}"
