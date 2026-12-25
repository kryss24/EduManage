"""Serializers des affectations d'enseignants aux classes."""

from rest_framework import serializers

from apps.academics.models import ClassroomTeacher, LanguageSection, Teacher
from apps.core.tenancy import TenantPrimaryKeyRelatedField


class ClassroomTeacherSerializer(serializers.ModelSerializer):
    """Maître d'une classe, avec ses coordonnées."""

    assignment_id = serializers.UUIDField(source="id", read_only=True)
    teacher_id = serializers.UUIDField(read_only=True)
    first_name = serializers.CharField(source="teacher.first_name", read_only=True)
    last_name = serializers.CharField(source="teacher.last_name", read_only=True)
    email = serializers.EmailField(source="teacher.email", read_only=True)
    phone = serializers.CharField(source="teacher.phone", read_only=True)
    is_active = serializers.BooleanField(source="teacher.is_active", read_only=True)

    class Meta:
        model = ClassroomTeacher
        fields = [
            "assignment_id",
            "teacher_id",
            "first_name",
            "last_name",
            "email",
            "phone",
            "is_active",
            "section",
        ]
        read_only_fields = fields


class StaffingSerializer(serializers.Serializer):
    """Documentation de la clé `staffing` d'une classe."""

    FR = ClassroomTeacherSerializer(allow_null=True)
    EN = ClassroomTeacherSerializer(allow_null=True)


class ClassroomTeachersResponseSerializer(serializers.Serializer):
    classroom = serializers.UUIDField()
    fr_teacher = ClassroomTeacherSerializer(allow_null=True)
    en_teacher = ClassroomTeacherSerializer(allow_null=True)
    is_complete = serializers.BooleanField()


class AssignTeacherSerializer(serializers.Serializer):
    teacher = TenantPrimaryKeyRelatedField(queryset=Teacher.objects.all())
    section = serializers.ChoiceField(choices=LanguageSection.choices, required=False)

    def validate(self, attrs):
        if attrs.get("section", attrs["teacher"].language_section) != (
            attrs["teacher"].language_section
        ):
            raise serializers.ValidationError(
                {"section": ["La section doit correspondre à celle de l'enseignant."]}
            )
        return attrs


def staffing_of(classroom) -> dict:
    """`{"FR": {...} | None, "EN": {...} | None}` pour une classe."""
    by_section = {item.section: item for item in classroom.classroom_teachers.all()}
    return {
        section: ClassroomTeacherSerializer(by_section[section]).data
        if section in by_section
        else None
        for section in LanguageSection.values
    }
