"""Notifications, demandes d'assistance et mots aux parents.

Les textes saisis sont stockés tels quels et ne sont jamais interprétés comme
du HTML : c'est à l'affichage de les échapper (React le fait par défaut).
"""

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import Q

from apps.accounts.models import User
from apps.accounts.school_access import has_access
from apps.core.models import TenantModel


class Notification(TenantModel):
    """Message court affiché dans l'application, pour un seul utilisateur."""

    class Category(models.TextChoices):
        GRADES = "GRADES", "Résultats"
        PAYMENT = "PAYMENT", "Paiement"
        ATTENDANCE = "ATTENDANCE", "Absence"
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
        if self.user_id and not has_access(self.user, self.school_id, User.Role.PARENT):
            raise ValidationError({"user": "Ce compte appartient à une autre école."})

    def __str__(self):
        return self.title


class SupportRequest(TenantModel):
    """Échange entre un parent et l'école, ouvert tant que les deux ne sont pas satisfaits.

    Le statut dit à qui est le tour. Un nouveau message retire l'accord de
    l'autre : personne ne clôt un échange sur un message qu'il n'a pas lu.
    """

    class Status(models.TextChoices):
        WAITING_SCHOOL = "WAITING_SCHOOL", "À traiter par l'école"
        WAITING_PARENT = "WAITING_PARENT", "En attente du parent"
        RESOLVED = "RESOLVED", "Réglée"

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
    status = models.CharField(
        "statut", max_length=14, choices=Status.choices, default=Status.WAITING_SCHOOL
    )
    parent_satisfied_at = models.DateTimeField("réglée pour le parent le", null=True, blank=True)
    school_satisfied_at = models.DateTimeField("réglée pour l'école le", null=True, blank=True)

    class Meta:
        verbose_name = "demande d'assistance"
        verbose_name_plural = "demandes d'assistance"
        ordering = ["-updated_at", "id"]
        constraints = [
            models.CheckConstraint(
                condition=Q(
                    status="RESOLVED",
                    parent_satisfied_at__isnull=False,
                    school_satisfied_at__isnull=False,
                )
                | (
                    ~Q(status="RESOLVED")
                    & (Q(parent_satisfied_at__isnull=True) | Q(school_satisfied_at__isnull=True))
                ),
                name="supportrequest_resolved_by_both",
            ),
        ]
        indexes = [
            models.Index(fields=["school", "status", "-updated_at"], name="supportrequest_list_idx")
        ]

    def clean(self):
        super().clean()
        if self.parent_id and not has_access(self.parent, self.school_id, User.Role.PARENT):
            raise ValidationError({"parent": "Ce compte appartient à une autre école."})

    def __str__(self):
        return self.subject


class SupportMessage(TenantModel):
    """Message d'un échange. Jamais modifié ni supprimé une fois envoyé."""

    request = models.ForeignKey(
        SupportRequest,
        verbose_name="demande",
        on_delete=models.CASCADE,
        related_name="messages",
    )
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        verbose_name="auteur",
        on_delete=models.PROTECT,
        related_name="+",
    )
    from_school = models.BooleanField("écrit par l'école")
    body = models.CharField("message", max_length=2000)

    class Meta:
        verbose_name = "message d'une demande"
        verbose_name_plural = "messages d'une demande"
        ordering = ["created_at", "id"]
        indexes = [models.Index(fields=["request", "created_at"], name="supportmessage_thread_idx")]

    def __str__(self):
        return self.body[:50]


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
    # Une même personne peut diriger et enseigner : son rôle au moment d'écrire est figé.
    # `NULL` : écrit avant SCRUM-41, quand un compte n'avait qu'un de ces deux rôles.
    from_direction = models.BooleanField("écrit par la direction", null=True, editable=False)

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
