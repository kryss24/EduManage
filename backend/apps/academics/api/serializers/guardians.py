"""Serializers des tuteurs."""

from rest_framework import serializers

from apps.academics.models import Guardian, StudentGuardian
from apps.core.serializers import SentenceListSerializer


class StudentGuardianSerializer(serializers.ModelSerializer):
    """Tuteur vu depuis la fiche d'un élève."""

    guardian_id = serializers.UUIDField(read_only=True)
    first_name = serializers.CharField(source="guardian.first_name", read_only=True)
    last_name = serializers.CharField(source="guardian.last_name", read_only=True)
    phone = serializers.CharField(source="guardian.phone", read_only=True)
    email = serializers.CharField(
        source="guardian.email", read_only=True, help_text="Vide si inconnue."
    )
    has_account = serializers.SerializerMethodField(
        help_text="Un compte lui a été ouvert, même s'il ne s'est pas encore connecté."
    )

    class Meta:
        model = StudentGuardian
        fields = [
            "guardian_id",
            "first_name",
            "last_name",
            "phone",
            "email",
            "relationship",
            "has_account",
        ]
        read_only_fields = ["relationship"]

    def get_has_account(self, obj) -> bool:
        return obj.guardian.user_id is not None


class GuardianSerializer(serializers.ModelSerializer):
    """Fiche d'un tuteur, partagée par tous ses enfants."""

    has_account = serializers.SerializerMethodField()
    create_account = serializers.BooleanField(write_only=True, required=False)

    class Meta:
        model = Guardian
        fields = [
            "id",
            "school",
            "first_name",
            "last_name",
            "phone",
            "email",
            "has_account",
            "create_account",
        ]
        read_only_fields = ["id", "school"]

    def get_has_account(self, obj) -> bool:
        return obj.user_id is not None


class GuardianInputSerializer(serializers.ModelSerializer):
    """Tuteur décrit par ses coordonnées ; retrouvé par son téléphone s'il existe."""

    relationship = serializers.ChoiceField(
        choices=StudentGuardian._meta.get_field("relationship").choices,
        required=False,
        allow_blank=True,
    )
    create_account = serializers.BooleanField(required=False)

    class Meta:
        model = Guardian
        fields = ["first_name", "last_name", "phone", "email", "relationship", "create_account"]


class AttachGuardianSerializer(GuardianInputSerializer):
    """Tuteur existant (`guardian_id`), ou ses coordonnées."""

    guardian_id = serializers.UUIDField(required=False)

    class Meta(GuardianInputSerializer.Meta):
        fields = ["guardian_id", *GuardianInputSerializer.Meta.fields]
        extra_kwargs = {"last_name": {"required": False}, "phone": {"required": False}}

    def validate(self, attrs):
        if "guardian_id" not in attrs:
            missing = [field for field in ("last_name", "phone") if field not in attrs]
            if missing:
                raise serializers.ValidationError(
                    {field: ["Ce champ est obligatoire."] for field in missing}
                )
        return attrs


class GuardianListInput(SentenceListSerializer):
    item_label = "Tuteur"

    def run_validation(self, data=serializers.empty):
        items = super().run_validation(data)
        phones = [item["phone"].replace(" ", "") for item in items]
        if len(set(phones)) != len(phones):
            raise serializers.ValidationError(["Deux tuteurs ont le même numéro de téléphone."])
        return items
