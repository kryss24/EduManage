"""Serializers des comptes d'une école et des liens de mot de passe."""

from rest_framework import serializers

from apps.accounts.lookups import user_by_email
from apps.accounts.models import User

from .school_view import as_seen


class SchoolUserSerializer(serializers.ModelSerializer):
    """Aucun mot de passe, `is_staff`, `is_superuser` ni `school` en écriture."""

    roles = serializers.SerializerMethodField(
        help_text="Rôles donnés par cette école : deux pour un parent qui y enseigne."
    )

    class Meta:
        model = User
        fields = [
            "id",
            "email",
            "first_name",
            "last_name",
            "phone",
            "role",
            "roles",
            "school",
            "is_active",
            "date_joined",
        ]
        read_only_fields = ["id", "email", "school", "date_joined"]

    def get_roles(self, user) -> list[str]:
        return sorted(getattr(user, "roles", None) or [user.role])

    def to_representation(self, instance):
        return super().to_representation(as_seen(instance))


class SchoolUserCreateSerializer(SchoolUserSerializer):
    class Meta(SchoolUserSerializer.Meta):
        read_only_fields = ["id", "school", "is_active", "date_joined"]
        # L'unicité est contrôlée ci-dessous, sans tenir compte de la casse.
        extra_kwargs = {"email": {"validators": []}}

    def validate_email(self, value):
        value = value.lower()
        if user_by_email(value) is not None:
            raise serializers.ValidationError("Cette adresse e-mail est déjà utilisée.")
        return value


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField(max_length=254)


class NewPasswordSerializer(serializers.Serializer):
    token = serializers.CharField(max_length=200)
    new_password = serializers.CharField(trim_whitespace=False, write_only=True, max_length=128)
    confirm_password = serializers.CharField(trim_whitespace=False, write_only=True, max_length=128)

    def validate(self, attrs):
        if attrs["new_password"] != attrs["confirm_password"]:
            raise serializers.ValidationError(
                {"confirm_password": "Les deux mots de passe ne correspondent pas."}
            )
        return attrs


class DetailSerializer(serializers.Serializer):
    detail = serializers.CharField()
