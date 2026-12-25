"""Serializers des enseignants.

Le salaire n'existe que dans les variantes `WithSalary` : pour les autres rôles
la clé est absente de la réponse, et non vide.
"""

from rest_framework import serializers

from apps.academics.models import Classroom, ClassroomTeacher, Teacher
from apps.core.tenancy import TenantModelSerializer, TenantPrimaryKeyRelatedField

from .subjects import SubjectSerializer


class TeacherAssignmentSerializer(serializers.ModelSerializer):
    classroom_name = serializers.CharField(source="classroom.name", read_only=True)
    academic_year = serializers.UUIDField(source="classroom.academic_year_id", read_only=True)
    academic_year_label = serializers.CharField(
        source="classroom.academic_year.label", read_only=True
    )

    class Meta:
        model = ClassroomTeacher
        fields = [
            "id",
            "classroom",
            "classroom_name",
            "academic_year",
            "academic_year_label",
            "section",
        ]
        read_only_fields = fields


class TeacherSerializer(TenantModelSerializer):
    """Enseignant en lecture. Attend un queryset de `with_teacher_details`."""

    account_is_active = serializers.SerializerMethodField(
        help_text="`null` si l'enseignant n'a pas de compte."
    )
    assignments = TeacherAssignmentSerializer(source="shown_assignments", many=True, read_only=True)
    subjects_count = serializers.SerializerMethodField()

    class Meta:
        model = Teacher
        fields = [
            "id",
            "school",
            "user",
            "account_is_active",
            "first_name",
            "last_name",
            "email",
            "phone",
            "language_section",
            "is_active",
            "assignments",
            "subjects_count",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_account_is_active(self, obj) -> bool | None:
        return obj.user.is_active if obj.user_id else None

    def get_subjects_count(self, obj) -> int:
        return len(obj.shown_subjects)


class TeacherWithSalarySerializer(TeacherSerializer):
    class Meta(TeacherSerializer.Meta):
        fields = [*TeacherSerializer.Meta.fields, "monthly_salary"]
        read_only_fields = fields


class TeacherDetailSerializer(TeacherSerializer):
    subjects = SubjectSerializer(source="shown_subjects", many=True, read_only=True)

    class Meta(TeacherSerializer.Meta):
        fields = [*TeacherSerializer.Meta.fields, "subjects"]
        read_only_fields = fields


class TeacherDetailWithSalarySerializer(TeacherDetailSerializer):
    class Meta(TeacherDetailSerializer.Meta):
        fields = [*TeacherDetailSerializer.Meta.fields, "monthly_salary"]
        read_only_fields = fields


class TeacherWriteSerializer(serializers.ModelSerializer):
    """Enseignant en écriture, réservé à la direction."""

    classroom_ids = TenantPrimaryKeyRelatedField(
        queryset=Classroom.objects.select_related("academic_year"), many=True, required=False
    )
    create_account = serializers.BooleanField(required=False)
    deactivate_account = serializers.BooleanField(required=False)

    class Meta:
        model = Teacher
        fields = [
            "first_name",
            "last_name",
            "email",
            "phone",
            "language_section",
            "monthly_salary",
            "is_active",
            "classroom_ids",
            "create_account",
            "deactivate_account",
        ]
        extra_kwargs = {"email": {"required": True, "allow_blank": False}}

    def validate_email(self, value):
        return value.lower()
