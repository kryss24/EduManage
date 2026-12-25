"""Serializer des classes."""

from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.academics.models import AcademicYear, Classroom, LanguageSection, Level
from apps.core.tenancy import TenantModelSerializer, TenantPrimaryKeyRelatedField

from ..services import check_year_not_archived
from .assignments import StaffingSerializer, staffing_of


class ClassroomSerializer(TenantModelSerializer):
    """Serializer pour les classes."""

    academic_year = TenantPrimaryKeyRelatedField(
        queryset=AcademicYear.objects.all(),
        required=True,
    )
    level = TenantPrimaryKeyRelatedField(
        queryset=Level.objects.all(),
        required=True,
    )
    academic_year_label = serializers.CharField(source="academic_year.label", read_only=True)
    level_name = serializers.CharField(source="level.name", read_only=True)
    students_count = serializers.SerializerMethodField()
    subjects_count = serializers.SerializerMethodField()
    staffing = serializers.SerializerMethodField()
    staffing_complete = serializers.SerializerMethodField()

    class Meta:
        model = Classroom
        fields = [
            "id",
            "school",
            "academic_year",
            "academic_year_label",
            "level",
            "level_name",
            "name",
            "capacity",
            "students_count",
            "subjects_count",
            "staffing",
            "staffing_complete",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "school",
            "academic_year_label",
            "level_name",
            "students_count",
            "subjects_count",
            "staffing",
            "staffing_complete",
            "created_at",
            "updated_at",
        ]
        validators = []

    def get_students_count(self, obj) -> int:
        if hasattr(obj, "students_count"):
            return obj.students_count
        return obj.enrollments.filter(student__is_active=True).count()

    def get_subjects_count(self, obj) -> int:
        if hasattr(obj, "subjects_count"):
            return obj.subjects_count
        return obj.subjects.count()

    @extend_schema_field(StaffingSerializer)
    def get_staffing(self, obj):
        return staffing_of(obj)

    def get_staffing_complete(self, obj) -> bool:
        return len(obj.classroom_teachers.all()) == len(LanguageSection)

    def validate(self, attrs):
        instance = self.instance

        if instance is not None:
            # Année scolaire immuable après création
            if "academic_year" in attrs and attrs["academic_year"] != instance.academic_year:
                raise serializers.ValidationError(
                    {"academic_year": "L'année scolaire d'une classe ne peut pas être modifiée."}
                )
            check_year_not_archived(instance.academic_year)
            academic_year = instance.academic_year
        else:
            academic_year = attrs.get("academic_year")
            check_year_not_archived(academic_year)

        name = attrs.get("name", getattr(instance, "name", None))

        if academic_year and name:
            name_clean = name.strip()
            qs = Classroom.objects.filter(academic_year=academic_year, name__iexact=name_clean)
            if instance:
                qs = qs.exclude(pk=instance.pk)
            if qs.exists():
                raise serializers.ValidationError(
                    {"name": "Une classe avec ce nom existe déjà pour cette année scolaire."}
                )

        return attrs
