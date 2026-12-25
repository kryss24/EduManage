"""Serializers des tuteurs."""

from rest_framework import serializers

from apps.academics.models import Guardian, StudentGuardian


class StudentGuardianSerializer(serializers.ModelSerializer):
    """Tuteur vu depuis la fiche d'un élève."""

    guardian_id = serializers.UUIDField(read_only=True)
    first_name = serializers.CharField(source="guardian.first_name", read_only=True)
    last_name = serializers.CharField(source="guardian.last_name", read_only=True)
    phone = serializers.CharField(source="guardian.phone", read_only=True)
    email = serializers.EmailField(source="guardian.email", read_only=True)

    class Meta:
        model = StudentGuardian
        fields = ["guardian_id", "first_name", "last_name", "phone", "email", "relationship"]
        read_only_fields = ["relationship"]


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


class GuardianListInput(serializers.ListSerializer):
    """Liste de tuteurs, dont les erreurs sont des phrases et non des objets."""

    def run_validation(self, data=serializers.empty):
        try:
            items = super().run_validation(data)
        except serializers.ValidationError as exc:
            raise serializers.ValidationError(self._as_sentences(exc.detail)) from exc
        phones = [item["phone"].replace(" ", "") for item in items]
        if len(set(phones)) != len(phones):
            raise serializers.ValidationError(["Deux tuteurs ont le même numéro de téléphone."])
        return items

    def _as_sentences(self, detail) -> list[str]:
        """Selon le cas, DRF renvoie une liste, ou un dictionnaire par position."""
        entries = detail.items() if isinstance(detail, dict) else enumerate(detail)
        sentences = []
        for position, errors in entries:
            if isinstance(errors, dict):
                sentences += self._guardian_sentences(int(position) + 1, errors)
            else:  # la liste elle-même est refusée (vide, mauvais type)
                sentences += [str(e) for e in (errors if isinstance(errors, list) else [errors])]
        return sentences

    def _guardian_sentences(self, number, errors) -> list[str]:
        sentences = []
        for field, messages in errors.items():
            known = self.child.fields.get(field)
            label = f" ({known.label})" if known is not None else ""
            sentences += [f"Tuteur {number}{label} : {message}" for message in messages]
        return sentences
