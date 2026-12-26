"""Serializers des demandes d'assistance."""

from rest_framework import serializers

from apps.communications.models import SupportMessage, SupportRequest


class SupportWriteSerializer(serializers.Serializer):
    student = serializers.UUIDField(required=False, allow_null=True, default=None)
    school = serializers.UUIDField(
        required=False,
        allow_null=True,
        default=None,
        help_text="Déduite de l'élève ; sans élève, obligatoire si le parent a plusieurs écoles.",
    )
    subject = serializers.CharField(min_length=3, max_length=120)
    description = serializers.CharField(min_length=5, max_length=2000)


class SupportMessageWriteSerializer(serializers.Serializer):
    body = serializers.CharField(max_length=2000)
    resolved = serializers.BooleanField(
        default=False, help_text="Pour l'auteur du message, la demande est réglée."
    )


class ParentSupportMessageSerializer(serializers.ModelSerializer):
    """Le parent voit « l'école », sans le nom de la personne qui répond."""

    class Meta:
        model = SupportMessage
        fields = ["id", "from_school", "body", "created_at"]
        read_only_fields = fields


class SchoolSupportMessageSerializer(ParentSupportMessageSerializer):
    author_name = serializers.CharField(source="author.get_full_name")

    class Meta(ParentSupportMessageSerializer.Meta):
        fields = [*ParentSupportMessageSerializer.Meta.fields, "author_name"]
        read_only_fields = fields


class SupportSerializer(serializers.ModelSerializer):
    student_name = serializers.SerializerMethodField()
    last_message = serializers.CharField(help_text="Début du dernier message.")

    class Meta:
        model = SupportRequest
        fields = [
            "id",
            "student",
            "student_name",
            "subject",
            "status",
            "parent_satisfied_at",
            "school_satisfied_at",
            "last_message",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_student_name(self, support) -> str | None:
        student = support.student
        return student and f"{student.first_name} {student.last_name}"


class ParentSupportSerializer(SupportSerializer):
    school_name = serializers.CharField(source="school.name")

    class Meta(SupportSerializer.Meta):
        fields = [*SupportSerializer.Meta.fields, "school", "school_name"]
        read_only_fields = fields


class SchoolSupportSerializer(SupportSerializer):
    parent_name = serializers.CharField(source="parent.get_full_name")
    parent_phone = serializers.CharField(source="parent.phone")

    class Meta(SupportSerializer.Meta):
        fields = [
            *SupportSerializer.Meta.fields,
            "parent",
            "parent_name",
            "parent_phone",
        ]
        read_only_fields = fields


class ParentSupportThreadSerializer(ParentSupportSerializer):
    messages = ParentSupportMessageSerializer(many=True)

    class Meta(ParentSupportSerializer.Meta):
        fields = [*ParentSupportSerializer.Meta.fields, "messages"]
        read_only_fields = fields


class SchoolSupportThreadSerializer(SchoolSupportSerializer):
    messages = SchoolSupportMessageSerializer(many=True)

    class Meta(SchoolSupportSerializer.Meta):
        fields = [*SchoolSupportSerializer.Meta.fields, "messages"]
        read_only_fields = fields
