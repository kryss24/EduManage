"""Serializers des matières."""

from rest_framework import serializers

from apps.academics.models import Classroom, Subject, Teacher
from apps.core.serializers import SentenceListSerializer
from apps.core.tenancy import TenantModelSerializer, TenantPrimaryKeyRelatedField

MAX_BULK_SUBJECTS = 50


class SubjectSerializer(TenantModelSerializer):
    """Matière en lecture."""

    classroom_name = serializers.CharField(source="classroom.name", read_only=True)
    teacher_name = serializers.CharField(source="teacher.__str__", read_only=True)
    teacher_section = serializers.CharField(source="teacher.language_section", read_only=True)
    is_mine = serializers.SerializerMethodField(help_text="Matière de l'utilisateur connecté.")

    class Meta:
        model = Subject
        fields = [
            "id",
            "school",
            "classroom",
            "classroom_name",
            "teacher",
            "teacher_name",
            "teacher_section",
            "name",
            "coefficient",
            "is_mine",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_is_mine(self, obj) -> bool:
        return obj.teacher.user_id == self.context["request"].user.id


class SubjectItemSerializer(serializers.ModelSerializer):
    """Matière en écriture, sans sa classe."""

    teacher = TenantPrimaryKeyRelatedField(queryset=Teacher.objects.all(), label="Enseignant")

    class Meta:
        model = Subject
        fields = ["name", "coefficient", "teacher"]
        extra_kwargs = {
            "coefficient": {
                "min_value": 1,
                "error_messages": {
                    "min_value": "Le coefficient doit être un entier supérieur ou égal à 1."
                },
            }
        }


class SubjectWriteSerializer(SubjectItemSerializer):
    classroom = TenantPrimaryKeyRelatedField(queryset=Classroom.objects.all())

    class Meta(SubjectItemSerializer.Meta):
        fields = ["classroom", *SubjectItemSerializer.Meta.fields]

    def validate_classroom(self, value):
        if self.instance is not None and value.pk != self.instance.classroom_id:
            raise serializers.ValidationError("Une matière ne peut pas changer de classe.")
        return value


class BulkSubjectsSerializer(serializers.Serializer):
    classroom = TenantPrimaryKeyRelatedField(queryset=Classroom.objects.all())
    items = SentenceListSerializer(
        child=SubjectItemSerializer(), allow_empty=False, max_length=MAX_BULK_SUBJECTS
    )


class BulkSubjectsCreatedSerializer(serializers.Serializer):
    created = SubjectSerializer(many=True)
    count = serializers.IntegerField()
