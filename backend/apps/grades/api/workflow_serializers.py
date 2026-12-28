"""Serializers de la validation des notes et des bulletins."""

from rest_framework import serializers

from apps.grades.models import GradeWorkflowEvent, ReportCard, ReportCardLine, WorkflowStatus

from .serializers import PASS_STATUSES, ProgressSerializer, SummaryStudentSerializer


class WorkflowListQuerySerializer(serializers.Serializer):
    classroom = serializers.UUIDField(required=False)
    sequence = serializers.UUIDField(required=False)
    status = serializers.ChoiceField(choices=WorkflowStatus.choices, required=False)
    all_sequences = serializers.BooleanField(
        default=False, help_text="Toutes les séquences de l'année, au lieu d'une seule."
    )


class ClassSequenceSerializer(serializers.Serializer):
    classroom = serializers.UUIDField()
    sequence = serializers.UUIDField()


class ReturnSerializer(ClassSequenceSerializer):
    comment = serializers.CharField(
        min_length=3,
        max_length=500,
        error_messages={
            "required": "Le motif du renvoi est obligatoire.",
            "blank": "Le motif du renvoi est obligatoire.",
            "min_length": "Précisez le motif (3 caractères au moins).",
        },
    )


class PublishSerializer(ClassSequenceSerializer):
    confirm_irreversible = serializers.BooleanField()

    def validate_confirm_irreversible(self, value):
        if not value:
            raise serializers.ValidationError("Confirmez que la publication est définitive.")
        return value


def _name(user) -> str | None:
    return user and (user.get_full_name() or user.email)


class WorkflowItemSerializer(serializers.Serializer):
    classroom = serializers.UUIDField(source="classroom.id")
    classroom_name = serializers.CharField(source="classroom.name")
    level_name = serializers.CharField(source="classroom.level.name")
    sequence = serializers.UUIDField(source="sequence.id")
    sequence_number = serializers.IntegerField(source="sequence.number")
    trimester = serializers.IntegerField(source="sequence.trimester")
    academic_year = serializers.UUIDField(source="classroom.academic_year_id")
    academic_year_label = serializers.CharField(source="classroom.academic_year.label")
    is_year_archived = serializers.BooleanField(source="classroom.academic_year.is_archived")
    workflow_status = serializers.CharField(source="state.status")
    total_subjects = serializers.IntegerField()
    completed_subjects = serializers.IntegerField()
    entered_grades = serializers.IntegerField()
    total_expected_grades = serializers.IntegerField()
    missing_grades = serializers.IntegerField()
    last_return_comment = serializers.SerializerMethodField()
    submitted_by_name = serializers.SerializerMethodField()
    submitted_at = serializers.DateTimeField(source="state.submitted_at", allow_null=True)
    validated_by_name = serializers.SerializerMethodField()
    validated_at = serializers.DateTimeField(source="state.validated_at", allow_null=True)
    published_by_name = serializers.SerializerMethodField()
    published_at = serializers.DateTimeField(source="state.published_at", allow_null=True)
    own_grades = serializers.BooleanField(help_text="La personne enseigne dans cette classe.")
    own_child = serializers.BooleanField(
        help_text="Un enseignant de cette classe y a son propre enfant."
    )

    def get_last_return_comment(self, item) -> str | None:
        return item["state"].last_return_comment or None

    def get_submitted_by_name(self, item) -> str | None:
        return _name(item["state"].submitted_by)

    def get_validated_by_name(self, item) -> str | None:
        return _name(item["state"].validated_by)

    def get_published_by_name(self, item) -> str | None:
        return _name(item["state"].published_by)


class WorkflowListSerializer(serializers.Serializer):
    results = WorkflowItemSerializer(many=True)


class WorkflowSubjectSerializer(ProgressSerializer):
    subject = serializers.UUIDField()
    subject_name = serializers.CharField()
    coefficient = serializers.IntegerField()
    teacher_name = serializers.CharField()
    own_grades = serializers.BooleanField(help_text="La personne enseigne cette matière.")
    own_child = serializers.BooleanField(
        help_text="L'enseignant de cette matière note son propre enfant."
    )


class WorkflowEventSerializer(serializers.ModelSerializer):
    actor_name = serializers.SerializerMethodField()
    comment = serializers.SerializerMethodField()
    created_at = serializers.DateTimeField(source="occurred_at")

    class Meta:
        model = GradeWorkflowEvent
        fields = [
            "id",
            "action",
            "from_status",
            "to_status",
            "actor_name",
            "comment",
            "created_at",
            "own_grades",
        ]
        read_only_fields = fields

    def get_actor_name(self, event) -> str:
        return _name(event.actor)

    def get_comment(self, event) -> str | None:
        return event.comment or None


class WorkflowDetailSerializer(serializers.Serializer):
    summary = WorkflowItemSerializer()
    subjects = WorkflowSubjectSerializer(many=True)
    students = SummaryStudentSerializer(many=True)
    history = WorkflowEventSerializer(many=True)


class ReportCardSerializer(serializers.ModelSerializer):
    student_matricule = serializers.CharField(source="student.matricule")
    student_name = serializers.SerializerMethodField()
    classroom_name = serializers.CharField(source="classroom.name")
    sequence_number = serializers.IntegerField(source="sequence.number")
    trimester = serializers.IntegerField(source="sequence.trimester")
    academic_year = serializers.UUIDField(source="sequence.academic_year_id")
    academic_year_label = serializers.CharField(source="sequence.academic_year.label")
    average = serializers.FloatField()
    class_average = serializers.FloatField()
    pass_threshold = serializers.FloatField()
    pass_status = serializers.SerializerMethodField()

    class Meta:
        model = ReportCard
        fields = [
            "id",
            "student",
            "student_matricule",
            "student_name",
            "classroom",
            "classroom_name",
            "sequence",
            "sequence_number",
            "trimester",
            "academic_year",
            "academic_year_label",
            "average",
            "class_average",
            "rank",
            "class_size",
            "appreciation",
            "pass_threshold",
            "pass_status",
            "published_at",
        ]
        read_only_fields = fields

    def get_student_name(self, card) -> str:
        return f"{card.student.last_name} {card.student.first_name}"

    def get_pass_status(self, card) -> str:
        passed, failed = PASS_STATUSES
        return passed if card.average >= card.pass_threshold else failed


class ReportCardLineSerializer(serializers.ModelSerializer):
    value = serializers.FloatField()
    class_average = serializers.FloatField()

    class Meta:
        model = ReportCardLine
        fields = [
            "subject",
            "subject_name",
            "teacher_name",
            "coefficient",
            "value",
            "class_average",
        ]
        read_only_fields = fields


class ReportCardDetailSerializer(ReportCardSerializer):
    lines = ReportCardLineSerializer(many=True)

    class Meta(ReportCardSerializer.Meta):
        fields = [*ReportCardSerializer.Meta.fields, "lines"]
        read_only_fields = fields
