"""Réponses de l'assistant, décisions par élève et postes à pourvoir."""

from drf_spectacular.utils import extend_schema_serializer
from rest_framework import serializers

from apps.academics.models import Classroom, LanguageSection, Level, Teacher
from apps.rollover.models import Outcome, YearPlan

FEES = [("SAME", "Même montant"), ("RAISE", "Avec une hausse"), ("LATER", "Plus tard")]
UNITS = [("PERCENT", "%"), ("AMOUNT", "FCFA")]
PROMOTION = [("NOW", "Maintenant"), ("LATER", "Plus tard")]
BELOW = [("REPEAT", "Redoublent"), ("DECIDE", "Au cas par cas")]
SPREAD = [("GROUPS", "Garder les groupes"), ("BALANCE", "Équilibrer"), ("MANUAL", "À la main")]
LAST_LEVEL = [("LEAVE", "Quittent l'école"), ("DECIDE", "Au cas par cas")]
UNPAID = [("ENROLL", "Avec un avertissement"), ("HOLD", "En attente")]
MAX_ROWS = 200


class PeriodAnswerSerializer(serializers.Serializer):
    start_date = serializers.DateField()
    end_date = serializers.DateField()


class ClassAnswerSerializer(serializers.Serializer):
    key = serializers.CharField(max_length=36)
    source = serializers.UUIDField(allow_null=True)
    name = serializers.CharField(max_length=50, allow_blank=True)
    level = serializers.UUIDField()
    capacity = serializers.IntegerField(min_value=1, max_value=32767, allow_null=True)
    kept = serializers.BooleanField()


class PlanPostSerializer(serializers.Serializer):
    classroom = serializers.CharField(max_length=36)
    section = serializers.ChoiceField(choices=LanguageSection.choices)
    teacher = serializers.UUIDField(allow_null=True)


class FeeAnswerSerializer(serializers.Serializer):
    classroom = serializers.CharField(max_length=36)
    amount = serializers.IntegerField(min_value=1, max_value=2_000_000_000)


class AnswersSerializer(serializers.Serializer):
    """Enregistre aussi des réponses incomplètes : `blockers` dit ce qui manque."""

    label = serializers.CharField(max_length=20)
    start_date = serializers.DateField()
    end_date = serializers.DateField()
    keep_sequences = serializers.BooleanField()
    sequences = PeriodAnswerSerializer(many=True, max_length=6)
    keep_classes = serializers.BooleanField()
    classes = ClassAnswerSerializer(many=True, max_length=MAX_ROWS)
    keep_subjects = serializers.BooleanField()
    keep_teachers = serializers.BooleanField()
    posts = PlanPostSerializer(many=True, max_length=2 * MAX_ROWS)
    keep_timetable = serializers.BooleanField()
    fees = serializers.ChoiceField(choices=FEES)
    raise_value = serializers.IntegerField(min_value=0, max_value=10_000_000)
    raise_unit = serializers.ChoiceField(choices=UNITS)
    fee_amounts = FeeAnswerSerializer(many=True, max_length=MAX_ROWS)
    shift_due_dates = serializers.BooleanField()
    due_dates = serializers.ListField(child=serializers.DateField(), max_length=24)
    keep_debts = serializers.BooleanField()
    promotion = serializers.ChoiceField(choices=PROMOTION)
    pass_average = serializers.FloatField(min_value=0, max_value=20)
    below = serializers.ChoiceField(choices=BELOW)
    spread = serializers.ChoiceField(choices=SPREAD)
    last_level = serializers.ChoiceField(choices=LAST_LEVEL)
    unpaid = serializers.ChoiceField(choices=UNPAID)
    activate = serializers.BooleanField()

    def validate_classes(self, rows):
        plan = self.context["plan"]
        keys = [row["key"] for row in rows]
        if len(set(keys)) != len(keys):
            raise serializers.ValidationError("Deux classes ont la même clé.")
        levels = set(Level.objects.filter(school=plan.school_id).values_list("pk", flat=True))
        sources = Classroom.objects.filter(academic_year=plan.source_year_id)
        sources = set(sources.values_list("pk", flat=True))
        if any(row["level"] not in levels for row in rows):
            raise serializers.ValidationError("Niveau introuvable.")
        if any(row["source"] and row["source"] not in sources for row in rows):
            raise serializers.ValidationError("Classe d'origine introuvable.")
        return rows

    def validate_posts(self, rows):
        teachers = Teacher.objects.filter(school=self.context["plan"].school_id, is_active=True)
        sections = dict(teachers.values_list("pk", "language_section"))
        posts = [(row["classroom"], row["section"]) for row in rows]
        if len(set(posts)) != len(posts):
            raise serializers.ValidationError("Deux enseignants sur le même poste.")
        for row in rows:
            if row["teacher"] and sections.get(row["teacher"]) != row["section"]:
                raise serializers.ValidationError("Enseignant introuvable pour cette section.")
        return rows


class StartSerializer(serializers.Serializer):
    year = serializers.UUIDField(
        required=False, help_text="Année déjà créée à la main : seul le passage est à faire."
    )


class SaveAnswersSerializer(serializers.Serializer):
    step = serializers.IntegerField(min_value=1, max_value=6, required=False)
    answers = serializers.DictField(help_text="Une partie des réponses suffit.")


class CountsSerializer(serializers.Serializer):
    admitted = serializers.IntegerField()
    repeats = serializers.IntegerField()
    leaves = serializers.IntegerField()
    undecided = serializers.IntegerField()


class BlockerSerializer(serializers.Serializer):
    step = serializers.IntegerField()
    message = serializers.CharField()


class SourceClassSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    name = serializers.CharField()
    fee_total = serializers.IntegerField(allow_null=True)
    installments_count = serializers.IntegerField()
    fr_subjects = serializers.IntegerField()
    en_subjects = serializers.IntegerField()
    fr_lessons = serializers.IntegerField()
    en_lessons = serializers.IntegerField()


class PlanNamedSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    name = serializers.CharField()


class PlanTeacherSerializer(PlanNamedSerializer):
    section = serializers.ChoiceField(choices=LanguageSection.choices)


class DebtsSummarySerializer(serializers.Serializer):
    students_count = serializers.IntegerField()
    amount = serializers.IntegerField()


class PlanRowSerializer(serializers.ModelSerializer):
    """Une préparation dans la liste des années."""

    label = serializers.SerializerMethodField()
    waiting_count = serializers.SerializerMethodField(
        help_text="Élèves de l'année de départ pas encore réinscrits, hors départs."
    )

    class Meta:
        model = YearPlan
        fields = [
            "id",
            "label",
            "source_year",
            "year",
            "step",
            "waiting_count",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_label(self, plan) -> str:
        return plan.year.label if plan.year_id else plan.answers["label"]

    def get_waiting_count(self, plan) -> int:
        return self.context["waiting"].get(plan.pk, 0)


class YearCountSerializer(serializers.Serializer):
    year = serializers.UUIDField()
    students_count = serializers.IntegerField()


@extend_schema_serializer(many=False)
class PlanRowsSerializer(serializers.Serializer):
    results = PlanRowSerializer(many=True)
    years = YearCountSerializer(many=True)


class PlanSerializer(serializers.Serializer):
    id = serializers.UUIDField(source="plan.id")
    year = serializers.UUIDField(source="plan.year_id", allow_null=True)
    step = serializers.IntegerField(source="plan.step")
    source_label = serializers.CharField(source="plan.source_year.label")
    answers = AnswersSerializer(source="plan.answers")
    levels = PlanNamedSerializer(many=True)
    teachers = PlanTeacherSerializer(many=True)
    source_classes = SourceClassSerializer(many=True)
    inactive_teachers = serializers.ListField(child=serializers.CharField())
    debts = DebtsSummarySerializer()
    pupils = CountsSerializer()
    blockers = BlockerSerializer(many=True)


class CreatedSerializer(serializers.Serializer):
    year = serializers.UUIDField()
    label = serializers.CharField()
    is_active = serializers.BooleanField()
    skipped_lessons = serializers.IntegerField(help_text="Cours non repris : deux à la même heure.")


class PupilsQuerySerializer(serializers.Serializer):
    classroom = serializers.UUIDField(required=False)


class PupilSerializer(serializers.Serializer):
    student = serializers.UUIDField(source="student.id")
    first_name = serializers.CharField(source="student.first_name")
    last_name = serializers.CharField(source="student.last_name")
    average = serializers.FloatField(allow_null=True)
    sequences_count = serializers.IntegerField()
    debt = serializers.IntegerField()
    outcome = serializers.ChoiceField(choices=Outcome.choices)
    target = serializers.CharField(allow_blank=True)
    reason = serializers.CharField(allow_blank=True)
    is_custom = serializers.BooleanField()
    is_enrolled = serializers.BooleanField()


class TargetSerializer(serializers.Serializer):
    key = serializers.CharField()
    name = serializers.CharField()
    level = serializers.UUIDField()
    capacity = serializers.IntegerField(allow_null=True)
    pupils_count = serializers.IntegerField()


class PupilClassSerializer(PlanNamedSerializer):
    level = serializers.UUIDField()
    counts = CountsSerializer()


class PupilsSerializer(serializers.Serializer):
    label = serializers.CharField(help_text="Année où les élèves seront inscrits.")
    pass_average = serializers.FloatField()
    classrooms = PupilClassSerializer(many=True)
    classroom = serializers.UUIDField(allow_null=True)
    targets = TargetSerializer(many=True)
    counts = CountsSerializer()
    students = PupilSerializer(many=True)


class PupilDecisionSerializer(serializers.Serializer):
    outcome = serializers.ChoiceField(choices=Outcome.choices)
    target = serializers.CharField(max_length=36, allow_blank=True, default="")
    reason = serializers.CharField(max_length=200, allow_blank=True, default="")


class EnrolledSerializer(CountsSerializer):
    enrolled = serializers.IntegerField()


class VacantQuerySerializer(serializers.Serializer):
    academic_year = serializers.UUIDField(required=False)


class VacantPostSerializer(serializers.Serializer):
    classroom = serializers.UUIDField()
    classroom_name = serializers.CharField()
    section = serializers.ChoiceField(choices=LanguageSection.choices)
    subjects_count = serializers.IntegerField()
    lessons_count = serializers.IntegerField()


@extend_schema_serializer(many=False)
class VacantPostsSerializer(serializers.Serializer):
    results = VacantPostSerializer(many=True)
