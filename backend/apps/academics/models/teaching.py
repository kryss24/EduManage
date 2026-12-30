"""Enseignement : enseignants, affectations et matières."""

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models
from django.db.models import Q
from django.db.models.functions import Lower

from apps.accounts.models import User, phone_validator
from apps.core.models import TenantModel


class LanguageSection(models.TextChoices):
    FR = "FR", "Français"
    EN = "EN", "Anglais"


class ContractType(models.TextChoices):
    PERMANENT = "PERMANENT", "Permanent"
    HOURLY = "HOURLY", "Vacataire"


class Teacher(TenantModel):
    # Une fiche par école : un même enseignant peut travailler dans plusieurs.
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        verbose_name="compte utilisateur",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="teacher_profiles",
    )
    last_name = models.CharField("nom", max_length=150)
    first_name = models.CharField("prénom", max_length=150)
    phone = models.CharField("téléphone", max_length=20, blank=True, validators=[phone_validator])
    # Adresse de contact ; l'adresse de connexion est celle du compte `user`.
    # `db_default` : l'ancienne version du code peut encore créer des enseignants.
    email = models.EmailField("email", blank=True, default="", db_default="")
    language_section = models.CharField(
        "section linguistique", max_length=2, choices=LanguageSection.choices
    )
    monthly_salary = models.PositiveIntegerField("salaire mensuel (FCFA)", null=True, blank=True)
    contract_type = models.CharField(
        "contrat",
        max_length=9,
        choices=ContractType.choices,
        default=ContractType.PERMANENT,
        db_default="PERMANENT",
    )
    hourly_rate = models.PositiveIntegerField(
        "taux horaire (FCFA)", null=True, blank=True, validators=[MinValueValidator(1)]
    )
    is_active = models.BooleanField("actif", default=True)

    class Meta:
        verbose_name = "enseignant"
        verbose_name_plural = "enseignants"
        ordering = ["last_name", "first_name"]
        constraints = [
            models.UniqueConstraint(
                "school",
                Lower("email"),
                condition=~Q(email=""),
                name="teacher_school_email_unique",
                violation_error_message="Un enseignant de cette école a déjà cette adresse e-mail.",
            ),
            models.UniqueConstraint(fields=["user", "school"], name="teacher_user_school_unique"),
        ]

    def clean(self):
        super().clean()
        if self.user_id:
            errors = {}
            accesses = self.user.school_accesses.filter(role=User.Role.TEACHER)
            if not accesses.exists():
                errors["user"] = "Le compte associé doit avoir le rôle Enseignant."
            elif not accesses.filter(school=self.school_id).exists():
                errors["user"] = "Le compte associé doit être relié à la même école."
            if errors:
                raise ValidationError(errors)

    def __str__(self):
        return f"{self.first_name} {self.last_name}"


class ClassroomTeacher(TenantModel):
    classroom = models.ForeignKey(
        "Classroom",
        verbose_name="classe",
        on_delete=models.PROTECT,
        related_name="classroom_teachers",
    )
    teacher = models.ForeignKey(
        "Teacher",
        verbose_name="enseignant",
        on_delete=models.PROTECT,
        related_name="classroom_teachers",
    )
    section = models.CharField(
        "section linguistique", max_length=2, choices=LanguageSection.choices
    )

    class Meta:
        verbose_name = "affectation enseignant/classe"
        verbose_name_plural = "affectations enseignant/classe"
        ordering = ["classroom", "section"]
        constraints = [
            models.UniqueConstraint(
                fields=["classroom", "section"], name="classroomteacher_classroom_section_unique"
            ),
            models.UniqueConstraint(
                fields=["classroom", "teacher"], name="classroomteacher_classroom_teacher_unique"
            ),
        ]

    def clean(self):
        super().clean()
        if self.teacher_id and self.section != self.teacher.language_section:
            raise ValidationError(
                {"section": "La section doit correspondre à la section de l'enseignant."}
            )

    def __str__(self):
        return f"{self.classroom} – {self.get_section_display()} – {self.teacher}"


class Subject(TenantModel):
    classroom = models.ForeignKey(
        "Classroom", verbose_name="classe", on_delete=models.PROTECT, related_name="subjects"
    )
    teacher = models.ForeignKey(
        "Teacher", verbose_name="enseignant", on_delete=models.PROTECT, related_name="subjects"
    )
    name = models.CharField("nom", max_length=100)
    coefficient = models.PositiveSmallIntegerField("coefficient")

    class Meta:
        verbose_name = "matière"
        verbose_name_plural = "matières"
        ordering = ["classroom", "name"]
        constraints = [
            models.UniqueConstraint(
                "classroom",
                Lower("name"),
                name="subject_classroom_name_ci_unique",
                violation_error_message="Cette matière existe déjà dans cette classe.",
            ),
            models.CheckConstraint(
                condition=Q(coefficient__gte=1), name="subject_coefficient_min_1"
            ),
        ]

    def clean(self):
        super().clean()
        if self.classroom_id and self.teacher_id:
            is_assigned = ClassroomTeacher.objects.filter(
                classroom_id=self.classroom_id, teacher_id=self.teacher_id
            ).exists()
            if not is_assigned:
                raise ValidationError({"teacher": "L'enseignant doit être affecté à cette classe."})

    def __str__(self):
        return f"{self.name} ({self.classroom})"
