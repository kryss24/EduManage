"""Serializers du choix de l'école par l'enseignant."""

from rest_framework import serializers


class TeacherSchoolSerializer(serializers.Serializer):
    id = serializers.UUIDField(source="school.id")
    name = serializers.CharField(source="school.name")
    city = serializers.CharField(source="school.city")
    currency = serializers.CharField(source="school.currency")
    timezone = serializers.CharField(source="school.timezone")
    classrooms = serializers.ListField(
        child=serializers.CharField(), help_text="Ses classes de l'année active."
    )


class TeacherSchoolRequestSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    school_name = serializers.CharField(source="school__name")
    created_at = serializers.DateTimeField()


class TeacherSchoolsSerializer(serializers.Serializer):
    results = TeacherSchoolSerializer(many=True)
    requests = TeacherSchoolRequestSerializer(many=True)


class SchoolAnswerSerializer(serializers.Serializer):
    ok = serializers.BooleanField()
