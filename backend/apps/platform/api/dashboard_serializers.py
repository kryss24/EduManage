"""Réponse de la vue globale."""

from rest_framework import serializers

from apps.accounts.models import SPACE_CHOICES
from apps.platform.modules import Module
from apps.tenants.models import School


class PlatformStepsSerializer(serializers.Serializer):
    """Date de chaque première fois ; `null` si elle n'est pas arrivée."""

    classrooms = serializers.DateTimeField(allow_null=True)
    students = serializers.DateTimeField(allow_null=True)
    teachers = serializers.DateTimeField(allow_null=True)
    grades = serializers.DateTimeField(allow_null=True)
    payment = serializers.DateTimeField(allow_null=True)
    results = serializers.DateTimeField(allow_null=True)
    parent = serializers.DateTimeField(allow_null=True)


class PlatformSchoolSerializer(serializers.Serializer):
    id = serializers.UUIDField(source="school.id")
    name = serializers.CharField(source="school.name")
    city = serializers.CharField(source="school.city")
    currency = serializers.CharField(source="school.currency")
    timezone = serializers.CharField(source="school.timezone")
    plan = serializers.ChoiceField(source="school.plan", choices=School.Plan.choices)
    is_active = serializers.BooleanField(source="school.is_active")
    academic_year_label = serializers.CharField(allow_null=True)
    classrooms_count = serializers.IntegerField()
    students_count = serializers.IntegerField()
    teachers_count = serializers.IntegerField()
    classrooms_limit = serializers.IntegerField(allow_null=True)
    students_limit = serializers.IntegerField(allow_null=True)
    created_at = serializers.DateTimeField(source="school.created_at")
    last_activity_at = serializers.DateTimeField(allow_null=True)
    active_users_count = serializers.IntegerField()
    steps = PlatformStepsSerializer()


class PlatformRoleSerializer(serializers.Serializer):
    role = serializers.ChoiceField(choices=SPACE_CHOICES)
    accounts_count = serializers.IntegerField()
    weekly_active = serializers.ListField(child=serializers.IntegerField())


class PlatformModuleSerializer(serializers.Serializer):
    module = serializers.ChoiceField(choices=Module.choices)
    schools_count = serializers.IntegerField()
    actions_count = serializers.IntegerField()
    errors_count = serializers.IntegerField()
    response_ms = serializers.IntegerField(allow_null=True)


class PlatformDashboardSerializer(serializers.Serializer):
    active_schools_count = serializers.IntegerField()
    inactive_schools_count = serializers.IntegerField()
    students_count = serializers.IntegerField()
    teachers_count = serializers.IntegerField()
    parents_count = serializers.IntegerField()
    schools = PlatformSchoolSerializer(many=True)
    weeks = serializers.ListField(child=serializers.DateField())
    roles = PlatformRoleSerializer(many=True)
    modules = PlatformModuleSerializer(many=True)
    busy_hours = serializers.ListField(
        child=serializers.ListField(child=serializers.IntegerField())
    )
