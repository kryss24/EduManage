"""Serializers des demandes d'assistance."""

from rest_framework import serializers

from apps.communications.models import SupportRequest


class SupportWriteSerializer(serializers.Serializer):
    student = serializers.UUIDField(required=False, allow_null=True, default=None)
    subject = serializers.CharField(min_length=3, max_length=120)
    description = serializers.CharField(min_length=5, max_length=2000)


class SupportReplySerializer(serializers.Serializer):
    reply = serializers.CharField(max_length=2000)


class ParentSupportSerializer(serializers.ModelSerializer):
    """Ce que voit le parent : la réponse, sans le nom de la personne qui répond."""

    student_name = serializers.SerializerMethodField()
    school_reply = serializers.SerializerMethodField()

    class Meta:
        model = SupportRequest
        fields = [
            "id",
            "student",
            "student_name",
            "subject",
            "description",
            "status",
            "school_reply",
            "replied_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_student_name(self, support) -> str | None:
        student = support.student
        return student and f"{student.first_name} {student.last_name}"

    def get_school_reply(self, support) -> str | None:
        return support.school_reply or None


class SchoolSupportSerializer(ParentSupportSerializer):
    parent_name = serializers.CharField(source="parent.get_full_name")
    parent_phone = serializers.CharField(source="parent.phone")
    replied_by_name = serializers.SerializerMethodField()

    class Meta(ParentSupportSerializer.Meta):
        fields = [
            *ParentSupportSerializer.Meta.fields,
            "parent",
            "parent_name",
            "parent_phone",
            "replied_by_name",
        ]
        read_only_fields = fields

    def get_replied_by_name(self, support) -> str | None:
        return support.replied_by and support.replied_by.get_full_name()
