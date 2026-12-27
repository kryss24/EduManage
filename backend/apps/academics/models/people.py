"""Personnes : élèves, inscriptions et tuteurs."""

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models

from apps.accounts.models import User, phone_validator
from apps.core.models import TenantModel


class Gender(models.TextChoices):
    MALE = "M", "Masculin"
    FEMALE = "F", "Féminin"


class Student(TenantModel):
    matricule = models.CharField("matricule", max_length=30)
    last_name = models.CharField("nom", max_length=150)
    first_name = models.CharField("prénom", max_length=150)
    birth_date = models.DateField("date de naissance")
    gender = models.CharField("sexe", max_length=1, choices=Gender.choices)
    # Inutilisé : les photos sont dans `StudentPhoto`. À supprimer dans un ticket ultérieur.
    photo = models.ImageField("photo", upload_to="students/photos/", blank=True, null=True)
    # `db_default` : l'ancienne version du code peut encore créer des élèves
    # pendant un déploiement ou après un retour arrière.
    is_active = models.BooleanField("actif", default=True, db_default=True)

    class Meta:
        verbose_name = "élève"
        verbose_name_plural = "élèves"
        ordering = ["last_name", "first_name"]
        constraints = [
            models.UniqueConstraint(
                fields=["school", "matricule"], name="student_school_matricule_unique"
            ),
        ]

    def __str__(self):
        return f"{self.first_name} {self.last_name} ({self.matricule})"


class Enrollment(TenantModel):
    student = models.ForeignKey(
        "Student", verbose_name="élève", on_delete=models.PROTECT, related_name="enrollments"
    )
    classroom = models.ForeignKey(
        "Classroom", verbose_name="classe", on_delete=models.PROTECT, related_name="enrollments"
    )
    academic_year = models.ForeignKey(
        "AcademicYear",
        verbose_name="année scolaire",
        on_delete=models.PROTECT,
        related_name="enrollments",
    )

    class Meta:
        verbose_name = "inscription"
        verbose_name_plural = "inscriptions"
        ordering = ["academic_year", "classroom", "student"]
        constraints = [
            models.UniqueConstraint(
                fields=["student", "academic_year"], name="enrollment_student_academic_year_unique"
            ),
        ]

    def save(self, *args, **kwargs):
        if self.classroom_id:
            self.academic_year_id = self.classroom.academic_year_id
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.student} → {self.classroom}"


class Guardian(TenantModel):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        verbose_name="compte utilisateur",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="guardian_profiles",
    )
    last_name = models.CharField("nom", max_length=150)
    first_name = models.CharField("prénom", max_length=150, blank=True)
    phone = models.CharField("téléphone", max_length=20, validators=[phone_validator])
    email = models.EmailField("email", blank=True)

    class Meta:
        verbose_name = "parent/tuteur"
        verbose_name_plural = "parents/tuteurs"
        ordering = ["last_name", "first_name"]
        constraints = [
            # Un compte parent a une fiche dans chacune de ses écoles.
            models.UniqueConstraint(fields=["user", "school"], name="guardian_user_school_unique")
        ]

    def clean(self):
        super().clean()
        if self.user_id:
            errors = {}
            accesses = self.user.school_accesses.filter(role=User.Role.PARENT)
            if not accesses.exists():
                errors["user"] = "Le compte associé doit avoir le rôle Parent."
            elif not accesses.filter(school=self.school_id).exists():
                errors["user"] = "Le compte associé doit être relié à la même école."
            if errors:
                raise ValidationError(errors)

    def __str__(self):
        return f"{self.first_name} {self.last_name}".strip() or self.phone


class Relationship(models.TextChoices):
    FATHER = "FATHER", "Père"
    MOTHER = "MOTHER", "Mère"
    TUTOR = "TUTOR", "Tuteur"
    OTHER = "OTHER", "Autre"


class StudentGuardian(TenantModel):
    student = models.ForeignKey(
        "Student", verbose_name="élève", on_delete=models.PROTECT, related_name="student_guardians"
    )
    guardian = models.ForeignKey(
        "Guardian",
        verbose_name="parent/tuteur",
        on_delete=models.PROTECT,
        related_name="student_guardians",
    )
    relationship = models.CharField(
        "lien de parenté", max_length=10, choices=Relationship.choices, blank=True
    )

    class Meta:
        verbose_name = "lien élève/tuteur"
        verbose_name_plural = "liens élève/tuteur"
        ordering = ["student", "guardian"]
        constraints = [
            models.UniqueConstraint(
                fields=["student", "guardian"], name="studentguardian_student_guardian_unique"
            ),
        ]

    def __str__(self):
        return f"{self.student} – {self.guardian}"
