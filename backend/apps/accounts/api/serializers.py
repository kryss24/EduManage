"""Serializers des comptes d'une école et des liens de mot de passe."""

from rest_framework import serializers

from apps.accounts.models import User
from apps.accounts.serializers import SpaceField

from .school_view import as_seen


class SchoolUserSerializer(serializers.ModelSerializer):
    """Aucun mot de passe, `is_staff`, `is_superuser` ni `school` en écriture."""

    roles = serializers.ListField(
        child=SpaceField(), read_only=True, help_text="Rôles donnés par cette école."
    )
    closed_roles = serializers.ListField(
        child=SpaceField(), read_only=True, help_text="Parmi `roles`, ceux qu'elle a coupés."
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
            "closed_roles",
            "school",
            "is_active",
            "date_joined",
        ]
        read_only_fields = ["id", "email", "school", "date_joined"]

    def to_representation(self, instance):
        return super().to_representation(as_seen(instance))


class SchoolUserCreateSerializer(SchoolUserSerializer):
    class Meta(SchoolUserSerializer.Meta):
        read_only_fields = ["id", "school", "is_active", "date_joined"]
        # Une adresse déjà connue peut recevoir une proposition : `create_school_user`.
        extra_kwargs = {"email": {"validators": []}}

    def validate_email(self, value):
        return value.lower()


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
