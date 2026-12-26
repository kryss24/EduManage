"""Réponses des tableaux de bord."""

from rest_framework import serializers

from apps.finance.api.serializers import FeeYearSerializer
from apps.finance.dues import TUITION_STATUSES
from apps.grades.api.serializers import EvolutionPointSerializer
from apps.grades.models import WorkflowStatus

from .admin_queries import PROGRESS_STATUSES


class SchoolEvolutionPointSerializer(EvolutionPointSerializer):
    published_classrooms_count = serializers.IntegerField()


class HeadcountSerializer(serializers.Serializer):
    classroom = serializers.UUIDField()
    classroom_name = serializers.CharField()
    students_count = serializers.IntegerField()
    girls_count = serializers.IntegerField()
    boys_count = serializers.IntegerField()
    average = serializers.FloatField(allow_null=True)


class LevelAverageSerializer(serializers.Serializer):
    level = serializers.UUIDField()
    level_name = serializers.CharField()
    students_count = serializers.IntegerField()
    average = serializers.FloatField(allow_null=True)


class TuitionStatusSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=TUITION_STATUSES)
    students_count = serializers.IntegerField()


class DashboardTuitionSerializer(serializers.Serializer):
    total_expected = serializers.IntegerField(source="recovery.expected")
    total_collected = serializers.IntegerField(source="recovery.collected")
    total_remaining = serializers.IntegerField(source="recovery.remaining")
    recovery_rate = serializers.FloatField(source="recovery.rate")
    overdue_students_count = serializers.IntegerField(source="recovery.overdue_students_count")
    today_collected = serializers.IntegerField()
    statuses = TuitionStatusSerializer(many=True)


class CashFlowSerializer(serializers.Serializer):
    month = serializers.CharField()
    tuition_collected = serializers.IntegerField(source="collected")
    salaries_paid = serializers.IntegerField(source="salaries")


class AverageRangeSerializer(serializers.Serializer):
    min = serializers.IntegerField()
    max = serializers.IntegerField()
    students_count = serializers.IntegerField()


class SequenceProgressSerializer(serializers.Serializer):
    sequence = serializers.UUIDField()
    sequence_number = serializers.IntegerField()
    status = serializers.ChoiceField(choices=PROGRESS_STATUSES)


class GradeProgressSerializer(serializers.Serializer):
    classroom = serializers.UUIDField()
    classroom_name = serializers.CharField()
    sequences = SequenceProgressSerializer(many=True)


class ActivitySerializer(serializers.Serializer):
    id = serializers.UUIDField()
    label = serializers.CharField()
    actor_name = serializers.CharField()
    created_at = serializers.DateTimeField()


class AdminDashboardSerializer(serializers.Serializer):
    academic_year = serializers.UUIDField(allow_null=True)
    academic_year_label = serializers.CharField(allow_null=True)
    available_years = FeeYearSerializer(many=True)
    students_count = serializers.IntegerField()
    girls_count = serializers.IntegerField()
    boys_count = serializers.IntegerField()
    teachers_count = serializers.IntegerField()
    classrooms_count = serializers.IntegerField()
    school_average = serializers.FloatField(allow_null=True)
    evolution = SchoolEvolutionPointSerializer(many=True)
    headcounts = HeadcountSerializer(many=True)
    level_averages = LevelAverageSerializer(many=True)
    tuition = DashboardTuitionSerializer()
    cash_flow = CashFlowSerializer(many=True)
    average_distribution = AverageRangeSerializer(many=True)
    grade_progress = GradeProgressSerializer(many=True)
    recent_activities = ActivitySerializer(many=True)


class CurrentSequenceSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    number = serializers.IntegerField()
    start_date = serializers.DateField()
    end_date = serializers.DateField()


class TeacherSubjectSerializer(serializers.Serializer):
    subject = serializers.UUIDField()
    subject_name = serializers.CharField()
    entered_count = serializers.IntegerField()
    expected_count = serializers.IntegerField()
    entry_status = serializers.ChoiceField(choices=["NOT_STARTED", "PARTIAL", "COMPLETE"])
    evolution = EvolutionPointSerializer(many=True)


class TeacherClassroomSerializer(serializers.Serializer):
    classroom = serializers.UUIDField()
    classroom_name = serializers.CharField()
    students_count = serializers.IntegerField()
    workflow_status = serializers.ChoiceField(choices=WorkflowStatus.choices)
    subjects = TeacherSubjectSerializer(many=True)


class TeacherDashboardSerializer(serializers.Serializer):
    academic_year = serializers.UUIDField(allow_null=True)
    academic_year_label = serializers.CharField(allow_null=True)
    sequence = CurrentSequenceSerializer(allow_null=True)
    classrooms_count = serializers.IntegerField()
    students_count = serializers.IntegerField()
    entered_count = serializers.IntegerField()
    expected_count = serializers.IntegerField()
    classrooms = TeacherClassroomSerializer(many=True)
