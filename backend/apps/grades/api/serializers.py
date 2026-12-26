"""Serializers des notes : nombres JSON, jamais de texte pour une note."""

from rest_framework import serializers

from apps.academics.models import AcademicYear, LanguageSection
from apps.core.serializers import SentenceListSerializer
from apps.core.tenancy import TenantPrimaryKeyRelatedField
from apps.grades.models import Grade

ENTRY_STATUSES = ["NOT_STARTED", "PARTIAL", "COMPLETE"]
PASS_STATUSES = ["PASS", "FAIL"]
LINE_STATUSES = ["saved", "error", "conflict"]
MAX_GRID_LINES = 500


class GridQuerySerializer(serializers.Serializer):
    subject = serializers.UUIDField()
    sequence = serializers.UUIDField()


class StatusQuerySerializer(serializers.Serializer):
    classroom = serializers.UUIDField(required=False)
    sequence = serializers.UUIDField(required=False)


class SummaryQuerySerializer(serializers.Serializer):
    sequence = serializers.UUIDField(required=False)


class StudentGradesQuerySerializer(serializers.Serializer):
    academic_year = TenantPrimaryKeyRelatedField(
        queryset=AcademicYear.objects.all(), required=False
    )
    sequence = serializers.UUIDField(required=False)
    subject = serializers.UUIDField(required=False)


class GridLineSerializer(serializers.Serializer):
    student = serializers.UUIDField(label="élève")
    # Contrôlée ligne par ligne par le service, pour ne pas bloquer les autres.
    # Obligatoire : une note oubliée ne doit pas être prise pour un effacement.
    value = serializers.JSONField(label="note", allow_null=True)
    base_updated_at = serializers.DateTimeField(
        label="version connue",
        required=False,
        allow_null=True,
        help_text="`updated_at` de la note affichée à l'enseignant ; `null` s'il n'y en avait pas.",
    )

    class Meta:
        list_serializer_class = SentenceListSerializer


class GridSaveSerializer(GridQuerySerializer):
    grades = GridLineSerializer(many=True, allow_empty=False, max_length=MAX_GRID_LINES)
    detect_conflicts = serializers.BooleanField(
        default=False,
        help_text="Signale les conflits ligne par ligne. Exige l'en-tête `Idempotency-Key`.",
    )


class ProgressSerializer(serializers.Serializer):
    graded_count = serializers.IntegerField()
    total_students = serializers.IntegerField()
    entry_status = serializers.ChoiceField(choices=ENTRY_STATUSES)
    class_average = serializers.FloatField(allow_null=True)


class GridSubjectSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    name = serializers.CharField()
    coefficient = serializers.IntegerField()
    classroom = serializers.UUIDField(source="classroom_id")
    classroom_name = serializers.CharField(source="classroom.name")
    teacher = serializers.UUIDField(source="teacher_id")
    teacher_name = serializers.CharField(source="teacher.__str__")
    teacher_section = serializers.ChoiceField(
        source="teacher.language_section", choices=LanguageSection.choices
    )


class SequenceRefSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    number = serializers.IntegerField()
    trimester = serializers.IntegerField()


class GridSequenceSerializer(SequenceRefSerializer):
    academic_year = serializers.UUIDField(source="academic_year_id")
    academic_year_label = serializers.CharField(source="academic_year.label")


class GridRowSerializer(serializers.Serializer):
    student = serializers.UUIDField()
    matricule = serializers.CharField()
    first_name = serializers.CharField()
    last_name = serializers.CharField()
    value = serializers.FloatField(allow_null=True)
    updated_at = serializers.DateTimeField(allow_null=True)
    average = serializers.FloatField(allow_null=True)


class GridSerializer(ProgressSerializer):
    subject = GridSubjectSerializer()
    sequence = GridSequenceSerializer()
    is_year_archived = serializers.BooleanField()
    can_edit = serializers.BooleanField()
    lock_reason = serializers.CharField(allow_null=True)
    workflow_status = serializers.CharField()
    grade_step = serializers.FloatField()
    average_is_provisional = serializers.BooleanField()
    rows = GridRowSerializer(many=True)


class GridLineResultSerializer(serializers.Serializer):
    """Ligne `saved` : `average` et `updated_at`. `error` : `code` et `error`.
    `conflict` : `code`, `server_value` et `server_updated_at`."""

    student = serializers.UUIDField()
    status = serializers.ChoiceField(choices=LINE_STATUSES)
    value = serializers.FloatField(allow_null=True)
    updated_at = serializers.DateTimeField(allow_null=True, required=False)
    average = serializers.FloatField(allow_null=True, required=False)
    code = serializers.CharField(required=False)
    error = serializers.CharField(required=False)
    server_value = serializers.FloatField(allow_null=True, required=False)
    server_updated_at = serializers.DateTimeField(allow_null=True, required=False)


class GridSavedSerializer(ProgressSerializer):
    subject = serializers.UUIDField()
    sequence = serializers.UUIDField()
    saved_count = serializers.IntegerField()
    error_count = serializers.IntegerField()
    average_is_provisional = serializers.BooleanField()
    results = GridLineResultSerializer(many=True)


class SubjectStatusSerializer(ProgressSerializer):
    subject = serializers.UUIDField()
    subject_name = serializers.CharField()
    classroom = serializers.UUIDField()
    classroom_name = serializers.CharField()
    coefficient = serializers.IntegerField()
    teacher = serializers.UUIDField()
    teacher_name = serializers.CharField()
    teacher_section = serializers.ChoiceField(choices=LanguageSection.choices)
    workflow_status = serializers.CharField()
    can_edit = serializers.BooleanField()


class SubjectStatusesSerializer(serializers.Serializer):
    sequence = SequenceRefSerializer(allow_null=True)
    results = SubjectStatusSerializer(many=True)


class EvolutionPointSerializer(serializers.Serializer):
    sequence_id = serializers.UUIDField()
    sequence_number = serializers.IntegerField()
    label = serializers.CharField()
    average = serializers.FloatField()


class SummaryStudentSerializer(serializers.Serializer):
    student_id = serializers.UUIDField()
    matricule = serializers.CharField()
    first_name = serializers.CharField()
    last_name = serializers.CharField()
    average = serializers.FloatField(allow_null=True)
    rank = serializers.IntegerField(allow_null=True)
    appreciation = serializers.CharField(allow_null=True)
    graded_subjects_count = serializers.IntegerField()
    total_subjects_count = serializers.IntegerField()


class ClassroomSummarySerializer(serializers.Serializer):
    classroom = serializers.UUIDField()
    sequence = serializers.UUIDField(allow_null=True)
    workflow_status = serializers.CharField()
    average_is_provisional = serializers.BooleanField()
    students = SummaryStudentSerializer(many=True)
    evolution = EvolutionPointSerializer(many=True)


class StudentGradeSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    subject = serializers.UUIDField(source="subject_id")
    subject_name = serializers.CharField()
    coefficient = serializers.IntegerField()
    sequence = serializers.UUIDField(source="sequence_id")
    sequence_number = serializers.IntegerField()
    value = serializers.FloatField()
    updated_at = serializers.DateTimeField()


class StudentGradesSerializer(serializers.Serializer):
    student = serializers.UUIDField()
    academic_year = serializers.UUIDField(allow_null=True)
    academic_year_label = serializers.CharField(allow_null=True)
    average = serializers.FloatField(allow_null=True)
    average_is_provisional = serializers.BooleanField()
    pass_threshold = serializers.FloatField()
    pass_status = serializers.ChoiceField(choices=PASS_STATUSES, allow_null=True)
    grades = StudentGradeSerializer(many=True)
    evolution = EvolutionPointSerializer(many=True)


class GradeRecordSerializer(serializers.ModelSerializer):
    student_matricule = serializers.CharField(source="student.matricule")
    student_name = serializers.SerializerMethodField()
    classroom = serializers.UUIDField(source="subject.classroom_id")
    classroom_name = serializers.CharField(source="subject.classroom.name")
    subject_name = serializers.CharField()
    coefficient = serializers.IntegerField()
    sequence_number = serializers.IntegerField(source="sequence.number")
    value = serializers.FloatField()
    pass_status = serializers.SerializerMethodField()

    class Meta:
        model = Grade
        fields = [
            "id",
            "student",
            "student_matricule",
            "student_name",
            "classroom",
            "classroom_name",
            "subject",
            "subject_name",
            "coefficient",
            "sequence",
            "sequence_number",
            "value",
            "pass_status",
            "updated_at",
        ]
        read_only_fields = fields

    def get_student_name(self, grade) -> str:
        return f"{grade.student.last_name} {grade.student.first_name}"

    def get_pass_status(self, grade) -> str:
        passed, failed = PASS_STATUSES
        return passed if grade.value >= grade.pass_threshold else failed
