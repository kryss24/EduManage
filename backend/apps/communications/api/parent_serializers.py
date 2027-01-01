"""Réponses de l'espace parent : liste explicite de champs, rien d'interne."""

from rest_framework import serializers

from apps.accounts.models import User
from apps.communications.models import Notification
from apps.finance.api.payment_serializers import AccountInstallmentSerializer
from apps.finance.dues import TUITION_STATUSES
from apps.finance.models import Payment
from apps.grades.models import HonorPeriod
from apps.rollover.models import Outcome
from apps.tenants.plans import limits_for


class ChildSerializer(serializers.Serializer):
    """Attend un `apps.communications.children.Child`."""

    student_id = serializers.UUIDField(source="student.id")
    school = serializers.UUIDField(source="student.school_id")
    school_name = serializers.CharField(source="student.school.name")
    matricule = serializers.CharField(source="student.matricule")
    first_name = serializers.CharField(source="student.first_name")
    last_name = serializers.CharField(source="student.last_name")
    classroom = serializers.UUIDField(source="classroom.id", allow_null=True, default=None)
    classroom_name = serializers.CharField(source="classroom.name", default="Non inscrit")
    academic_year = serializers.UUIDField(source="year.id", allow_null=True, default=None)
    academic_year_label = serializers.CharField(source="year.label", default="")
    fr_teacher_name = serializers.SerializerMethodField()
    en_teacher_name = serializers.SerializerMethodField()

    def get_fr_teacher_name(self, child) -> str | None:
        return child.teachers.get("FR")

    def get_en_teacher_name(self, child) -> str | None:
        return child.teachers.get("EN")


class ChildrenSerializer(serializers.Serializer):
    results = ChildSerializer(many=True)


class YearQuerySerializer(serializers.Serializer):
    academic_year = serializers.UUIDField(required=False)


class SequenceQuerySerializer(YearQuerySerializer):
    sequence = serializers.UUIDField(required=False)


class ChildYearSerializer(serializers.Serializer):
    """Une année de l'enfant, la plus récente d'abord."""

    id = serializers.UUIDField(source="academic_year.id")
    label = serializers.CharField(source="academic_year.label")
    is_active = serializers.BooleanField(source="academic_year.is_active")
    classroom_name = serializers.CharField(source="classroom.name")
    remaining_amount = serializers.IntegerField(
        help_text="Reste à payer ; 0 si l'école ne le réclame plus."
    )


class AnnualSerializer(serializers.Serializer):
    average = serializers.FloatField()
    outcome = serializers.ChoiceField(choices=Outcome.choices, allow_null=True)
    next_classroom_name = serializers.CharField(allow_blank=True)


class PublishedSequenceSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    number = serializers.IntegerField()
    trimester = serializers.IntegerField()
    is_published = serializers.BooleanField()


class RecentGradeSerializer(serializers.Serializer):
    subject_id = serializers.UUIDField()
    subject_name = serializers.CharField()
    coefficient = serializers.IntegerField()
    value = serializers.FloatField()
    appreciation = serializers.CharField(allow_null=True)


class SubjectResultSerializer(RecentGradeSerializer):
    teacher_name = serializers.CharField()
    class_average = serializers.FloatField(allow_null=True)


class EvolutionSerializer(serializers.Serializer):
    sequence_id = serializers.UUIDField()
    sequence_number = serializers.IntegerField()
    label = serializers.CharField()
    average = serializers.FloatField()


class _ResultHeaderSerializer(serializers.Serializer):
    child = ChildSerializer()
    sequences = PublishedSequenceSerializer(many=True)
    selected_sequence = PublishedSequenceSerializer(allow_null=True)
    is_published = serializers.BooleanField()
    overall_average = serializers.FloatField(allow_null=True)
    rank = serializers.IntegerField(allow_null=True)
    class_average = serializers.FloatField(allow_null=True)
    class_size = serializers.IntegerField()
    appreciation = serializers.CharField(allow_null=True)
    evolution = EvolutionSerializer(many=True)


class ChildHonorRollSerializer(serializers.Serializer):
    """Tableau d'honneur obtenu. Le document lui-même est remis par l'école."""

    period = serializers.ChoiceField(choices=HonorPeriod.choices)
    period_label = serializers.CharField()
    sequence_numbers = serializers.ListField(child=serializers.IntegerField())
    academic_year = serializers.UUIDField()
    academic_year_label = serializers.CharField()
    classroom_name = serializers.CharField()
    average = serializers.FloatField()


class ChildResultsSerializer(_ResultHeaderSerializer):
    subjects = SubjectResultSerializer(many=True)
    honor_rolls = ChildHonorRollSerializer(many=True)
    years = ChildYearSerializer(many=True)
    annual = AnnualSerializer(allow_null=True, help_text="Une fois les 6 séquences publiées.")


class NextInstallmentSerializer(serializers.Serializer):
    label = serializers.CharField()
    due_date = serializers.DateField()
    remaining_amount = serializers.IntegerField()


class TuitionSummarySerializer(serializers.Serializer):
    overall_status = serializers.ChoiceField(choices=TUITION_STATUSES)
    total_due = serializers.IntegerField()
    total_paid = serializers.IntegerField()
    total_remaining = serializers.IntegerField()
    next_installment = NextInstallmentSerializer(allow_null=True)


class ChildOverviewSerializer(_ResultHeaderSerializer):
    recent_grades = RecentGradeSerializer(many=True)
    tuition_summary = TuitionSummarySerializer()


class ChildPaymentSerializer(serializers.ModelSerializer):
    """Sans la note interne, le nom du caissier ni le motif d'annulation."""

    receipt_number = serializers.CharField(source="receipt.number")
    receipt_url = serializers.SerializerMethodField()
    installment_label = serializers.CharField(source="installment.label")

    class Meta:
        model = Payment
        fields = [
            "id",
            "receipt_number",
            "receipt_url",
            "installment",
            "installment_label",
            "amount",
            "payment_method",
            "status",
            "paid_at",
        ]
        read_only_fields = fields

    def get_receipt_url(self, payment) -> str:
        return f"/api/payments/{payment.id}/receipt.pdf"


class ChildTuitionSerializer(TuitionSummarySerializer):
    child = ChildSerializer()
    reference_date = serializers.DateField()
    years = ChildYearSerializer(many=True)
    is_waived = serializers.BooleanField(help_text="L'école ne réclame plus le reste à payer.")
    installments = AccountInstallmentSerializer(many=True)
    payments = ChildPaymentSerializer(many=True)


class NotificationSerializer(serializers.ModelSerializer):
    school_name = serializers.CharField(source="school.name")
    is_read = serializers.SerializerMethodField()
    student_id = serializers.UUIDField(allow_null=True)

    class Meta:
        model = Notification
        fields = [
            "id",
            "school",
            "school_name",
            "title",
            "message",
            "category",
            "link",
            "is_read",
            "read_at",
            "student_id",
            "created_at",
        ]
        read_only_fields = fields

    def get_is_read(self, notification) -> bool:
        return notification.read_at is not None


class SchoolChoiceSerializer(serializers.Serializer):
    school = serializers.UUIDField(required=False)


class UnreadCountSerializer(serializers.Serializer):
    unread_count = serializers.IntegerField()


class DoneSerializer(serializers.Serializer):
    ok = serializers.BooleanField()


class LinkedSchoolSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    name = serializers.CharField()
    can_message = serializers.SerializerMethodField(
        help_text="Son offre comprend les mots, les demandes et les notifications."
    )

    def get_can_message(self, school) -> bool:
        return limits_for(school).parent_messages


class SchoolRequestSerializer(serializers.Serializer):
    """Le strict nécessaire pour reconnaître l'école, avant tout accord."""

    id = serializers.UUIDField()
    school_name = serializers.CharField()
    student_names = serializers.ListField(
        child=serializers.CharField(), help_text="Prénom et initiale : « Junior T. »."
    )
    created_at = serializers.DateTimeField()


class ParentSchoolsSerializer(serializers.Serializer):
    results = LinkedSchoolSerializer(many=True)
    requests = SchoolRequestSerializer(many=True)


class ParentProfileSerializer(serializers.ModelSerializer):
    """Seuls le prénom, le nom et le téléphone se modifient."""

    children_count = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ["id", "first_name", "last_name", "email", "phone", "children_count"]
        read_only_fields = ["id", "email"]

    def update(self, instance, validated_data):
        """Ces champs seulement : `role` est ici l'espace ouvert, pas celui à enregistrer."""
        for field, value in validated_data.items():
            setattr(instance, field, value)
        instance.save(update_fields=list(validated_data))
        return instance

    def get_children_count(self, user) -> int:
        return self.context["children_count"]
