"""Serializers des élèves."""

from datetime import timedelta

from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.academics.models import Classroom, Enrollment, LanguageSection, Student
from apps.accounts.models import User
from apps.core.tenancy import TenantModelSerializer, TenantPrimaryKeyRelatedField

from ..services import school_today
from .guardians import GuardianInputSerializer, GuardianListInput, StudentGuardianSerializer

MIN_AGE, MAX_AGE = 2, 25
_YEAR = timedelta(days=365.25)


class EnrollmentSummarySerializer(serializers.ModelSerializer):
    classroom_name = serializers.CharField(source="classroom.name", read_only=True)
    academic_year_label = serializers.CharField(source="academic_year.label", read_only=True)

    class Meta:
        model = Enrollment
        fields = ["id", "classroom", "classroom_name", "academic_year", "academic_year_label"]
        read_only_fields = fields


class TeacherContactSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    full_name = serializers.CharField()
    phone = serializers.CharField(required=False)
    email = serializers.EmailField(required=False)


class ClassroomTeachersSerializer(serializers.Serializer):
    fr_teacher = TeacherContactSerializer(allow_null=True)
    en_teacher = TeacherContactSerializer(allow_null=True)


class StudentListSerializer(TenantModelSerializer):
    """Élève en lecture. Attend un queryset préparé par `with_student_details`."""

    photo_url = serializers.SerializerMethodField()
    photo_refused = serializers.BooleanField(
        read_only=True, help_text="Un parent ne souhaite pas de photo : l'envoi est refusé."
    )
    current_enrollment = serializers.SerializerMethodField()
    guardians = StudentGuardianSerializer(source="visible_guardians", many=True, read_only=True)

    class Meta:
        model = Student
        fields = [
            "id",
            "school",
            "matricule",
            "first_name",
            "last_name",
            "birth_date",
            "gender",
            "is_active",
            "photo_url",
            "photo_refused",
            "current_enrollment",
            "guardians",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_photo_url(self, obj) -> str | None:
        """Chemin protégé par le jeton ; `v` change avec la photo."""
        photo = getattr(obj, "stored_photo", None)
        return photo and f"/api/students/{obj.id}/photo/?v={photo.sha256[:12]}"

    @extend_schema_field(EnrollmentSummarySerializer(allow_null=True))
    def get_current_enrollment(self, obj):
        enrollment = next(iter(obj.shown_enrollments), None)
        return enrollment and EnrollmentSummarySerializer(enrollment).data


class StudentDetailSerializer(StudentListSerializer):
    classroom_teachers = serializers.SerializerMethodField()

    class Meta(StudentListSerializer.Meta):
        fields = [*StudentListSerializer.Meta.fields, "classroom_teachers"]
        read_only_fields = fields

    @extend_schema_field(ClassroomTeachersSerializer)
    def get_classroom_teachers(self, obj):
        enrollment = next(iter(obj.shown_enrollments), None)
        assignments = enrollment.classroom.classroom_teachers.all() if enrollment else []
        teachers = {assignment.section: assignment.teacher for assignment in assignments}
        return {
            "fr_teacher": self._contact(teachers.get(LanguageSection.FR)),
            "en_teacher": self._contact(teachers.get(LanguageSection.EN)),
        }

    def _contact(self, teacher):
        if teacher is None:
            return None
        contact = {"id": teacher.id, "full_name": str(teacher).strip()}
        # Les coordonnées personnelles des enseignants ne vont pas aux parents.
        if self.context["request"].user.role != User.Role.PARENT:
            contact["phone"] = teacher.phone
            contact["email"] = teacher.email
        return contact


class StudentWriteSerializer(serializers.ModelSerializer):
    """Élève en écriture : ni `school` ni `matricule`, fixés par le serveur."""

    classroom = TenantPrimaryKeyRelatedField(
        queryset=Classroom.objects.select_related("academic_year")
    )
    guardians = GuardianListInput(child=GuardianInputSerializer(), allow_empty=False)

    class Meta:
        model = Student
        fields = [
            "first_name",
            "last_name",
            "birth_date",
            "gender",
            "is_active",
            "classroom",
            "guardians",
        ]

    def validate_birth_date(self, value):
        age = school_today(self.context["school"]) - value
        if not MIN_AGE * _YEAR <= age <= MAX_AGE * _YEAR:
            raise serializers.ValidationError(
                f"La date de naissance doit correspondre à un âge de {MIN_AGE} à {MAX_AGE} ans."
            )
        return value

    def validate_classroom(self, value):
        # À la modification, on peut préparer l'inscription d'une année à venir.
        # Une année archivée est refusée ensuite, par une 409.
        year = value.academic_year
        if self.instance is None and not year.is_active and not year.is_archived:
            raise serializers.ValidationError("Choisissez une classe de l'année scolaire en cours.")
        return value


class WarningsSerializer(serializers.Serializer):
    """Ajouté aux réponses d'écriture : ce qui n'a pas pu être fait."""

    warnings = serializers.ListField(child=serializers.CharField(), read_only=True)


class StudentWrittenSerializer(StudentDetailSerializer, WarningsSerializer):
    """Documentation de la réponse d'une création ou d'une modification."""

    class Meta(StudentDetailSerializer.Meta):
        fields = [*StudentDetailSerializer.Meta.fields, "warnings"]
        read_only_fields = fields


class PhotoUploadSerializer(serializers.Serializer):
    photo = serializers.ImageField()


class PhotoUrlSerializer(serializers.Serializer):
    photo_url = serializers.CharField()
