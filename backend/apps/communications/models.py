"""Notifications, demandes d'assistance et mots aux parents.

Les textes saisis sont stockés tels quels et ne sont jamais interprétés comme
du HTML : c'est à l'affichage de les échapper (React le fait par défaut).
"""

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import Q

from apps.core.models import TenantModel


class Notification(TenantModel):
    """Message court affiché dans l'application, pour un seul utilisateur."""

    class Category(models.TextChoices):
        GRADES = "GRADES", "Résultats"
        PAYMENT = "PAYMENT", "Paiement"
        GENERAL = "GENERAL", "Général"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        verbose_name="destinataire",
        on_delete=models.CASCADE,
        related_name="notifications",
    )
    category = models.CharField("type", max_length=10, choices=Category.choices)
    title = models.CharField("titre", max_length=120)
    message = models.TextField("texte")
    link = models.CharField("lien interne", max_length=200, blank=True)
    student = models.ForeignKey(
        "academics.Student",
        verbose_name="élève",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="notifications",
    )
    event = models.CharField("évènement", max_length=80)
    read_at = models.DateTimeField("lue le", null=True, blank=True)

    class Meta:
        verbose_name = "notification"
        verbose_name_plural = "notifications"
        ordering = ["-created_at", "id"]
        constraints = [
            # Un évènement ne notifie jamais deux fois la même personne.
            models.UniqueConstraint(fields=["user", "event"], name="notification_user_event_unique")
        ]
        indexes = [
            models.Index(fields=["user", "-created_at"], name="notification_user_date_idx"),
            # Compteur interrogé toutes les 60 s par chaque parent connecté.
            models.Index(
                fields=["user"], condition=Q(read_at__isnull=True), name="notification_unread_idx"
            ),
            models.Index(fields=["created_at"], name="notification_created_idx"),
        ]

    def clean(self):
        super().clean()
        if self.user_id and self.user.school_id != self.school_id:
            raise ValidationError({"user": "Ce compte appartient à une autre école."})

    def __str__(self):
        return self.title


class SupportRequest(TenantModel):
    """Demande d'un parent à l'école, avec une seule réponse."""

    class Status(models.TextChoices):
        OPEN = "OPEN", "Ouverte"
        ANSWERED = "ANSWERED", "Répondue"
        CLOSED = "CLOSED", "Fermée"

    parent = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        verbose_name="parent",
        on_delete=models.PROTECT,
        related_name="support_requests",
    )
    student = models.ForeignKey(
        "academics.Student",
        verbose_name="élève",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="support_requests",
    )
    subject = models.CharField("objet", max_length=120)
    description = models.CharField("message", max_length=2000)
    status = models.CharField("statut", max_length=8, choices=Status.choices, default=Status.OPEN)
    school_reply = models.CharField("réponse de l'école", max_length=2000, blank=True)
    replied_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        verbose_name="répondue par",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="+",
    )
    replied_at = models.DateTimeField("répondue le", null=True, blank=True)

    class Meta:
        verbose_name = "demande d'assistance"
        verbose_name_plural = "demandes d'assistance"
        ordering = ["-created_at", "id"]
        constraints = [
            models.CheckConstraint(
                condition=~Q(status="OPEN") | Q(replied_at__isnull=True),
                name="supportrequest_open_has_no_reply",
            ),
            models.CheckConstraint(
                condition=~Q(status="ANSWERED") | Q(replied_at__isnull=False),
                name="supportrequest_answered_has_reply",
            ),
        ]
        indexes = [
            models.Index(fields=["school", "status", "-created_at"], name="supportrequest_list_idx")
        ]

    def clean(self):
        super().clean()
        if self.parent_id and self.parent.school_id != self.school_id:
            raise ValidationError({"parent": "Ce compte appartient à une autre école."})

    def __str__(self):
        return self.subject


class NoticeStatus(models.TextChoices):
    PENDING = "PENDING", "À valider"
    PUBLISHED = "PUBLISHED", "Publié"
    REJECTED = "REJECTED", "Refusé"


class SchoolNotice(TenantModel):
    """Mot aux parents de l'école, d'une classe ou d'un seul élève."""

    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        verbose_name="auteur",
        on_delete=models.PROTECT,
        related_name="school_notices",
    )
    message = models.CharField("message", max_length=300)
    classroom = models.ForeignKey(
        "academics.Classroom",
        verbose_name="classe",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="notices",
    )
    student = models.ForeignKey(
        "academics.Student",
        verbose_name="élève",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="notices",
    )
    visible_until = models.DateField("dernier jour d'affichage", null=True, blank=True)
    status = models.CharField("statut", max_length=9, choices=NoticeStatus.choices)
    rejection_reason = models.CharField("motif du refus", max_length=200, blank=True)
    published_at = models.DateTimeField("publié le", null=True, blank=True)

    class Meta:
        verbose_name = "mot aux parents"
        verbose_name_plural = "mots aux parents"
        ordering = ["-created_at", "id"]
        constraints = [
            models.CheckConstraint(
                condition=Q(status="PUBLISHED", published_at__isnull=False)
                | (~Q(status="PUBLISHED") & Q(published_at__isnull=True)),
                name="schoolnotice_published_at_consistent",
            ),
            models.CheckConstraint(
                condition=Q(student__isnull=True) | Q(classroom__isnull=False),
                name="schoolnotice_student_has_classroom",
            ),
        ]
        indexes = [models.Index(fields=["school", "status"], name="schoolnotice_status_idx")]

    def __str__(self):
        return self.message[:50]
