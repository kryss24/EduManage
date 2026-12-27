"""Serializers des mots aux parents."""

from rest_framework import serializers

from apps.accounts.models import User
from apps.communications.models import SchoolNotice


class NoticeWriteSerializer(serializers.Serializer):
    """Le statut et l'auteur ne se choisissent pas : ils sont ignorés s'ils sont envoyés."""

    message = serializers.CharField(max_length=300)
    classroom = serializers.UUIDField(allow_null=True, default=None)
    student = serializers.UUIDField(allow_null=True, default=None)
    visible_until = serializers.DateField(allow_null=True, default=None)


class NoticeReviewSerializer(serializers.Serializer):
    updated_at = serializers.DateTimeField()


class NoticeRejectSerializer(NoticeReviewSerializer):
    reason = serializers.CharField(max_length=200)


class SchoolNoticeSerializer(serializers.ModelSerializer):
    """Contexte : `today`, et `audience` pour le personnel (`None` pour un parent)."""

    classroom_name = serializers.CharField(source="classroom.name", default=None, allow_null=True)
    student_name = serializers.SerializerMethodField()
    is_expired = serializers.SerializerMethodField()
    author_name = serializers.SerializerMethodField()
    rejection_reason = serializers.SerializerMethodField()
    recipients_count = serializers.SerializerMethodField()

    class Meta:
        model = SchoolNotice
        fields = [
            "id",
            "message",
            "classroom",
            "classroom_name",
            "student",
            "student_name",
            "visible_until",
            "is_expired",
            "status",
            "author_name",
            "rejection_reason",
            "recipients_count",
            "created_at",
            "updated_at",
            "published_at",
        ]
        read_only_fields = fields

    def get_student_name(self, notice) -> str | None:
        student = notice.student
        return student and f"{student.first_name} {student.last_name}"

    def get_is_expired(self, notice) -> bool:
        return notice.visible_until is not None and notice.visible_until < self.context["today"]

    def get_author_name(self, notice) -> str | None:
        from_direction = notice.from_direction
        if from_direction is None:
            # Avant SCRUM-41 : un auteur dont le compte était celui d'un parent enseignait.
            from_direction = notice.author.role not in (User.Role.TEACHER, User.Role.PARENT)
        return None if from_direction else notice.author.get_full_name()

    def get_rejection_reason(self, notice) -> str | None:
        return (notice.rejection_reason or None) if self.context["audience"] else None

    def get_recipients_count(self, notice) -> int | None:
        audience = self.context["audience"]
        return len(audience.of(notice)) if audience else None
