"""Serializers des modèles de documents et de leurs zones."""

from __future__ import annotations

import math

from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.reports.models import DocumentTemplate, TemplatePage
from apps.reports.zones import MarkColumn, ZoneKey, missing_zones, zone_errors

Kind = DocumentTemplate.Kind
MAX_ZONES = 60
_COLOR = r"^#[0-9a-f]{6}\Z"


class Millimetres(serializers.FloatField):
    """Arrondi au dixième. « NaN » et « Infinity », que Python accepte, sont refusés."""

    def __init__(self, minimum=0, maximum=297, **kwargs):
        super().__init__(min_value=minimum, max_value=maximum, **kwargs)

    def to_internal_value(self, data):
        value = super().to_internal_value(data)
        if not math.isfinite(value):
            self.fail("invalid")
        return round(value, 1)


class MarkColumnSerializer(serializers.Serializer):
    key = serializers.ChoiceField(choices=MarkColumn.choices)
    width = Millimetres(minimum=5)


class ZoneSerializer(serializers.Serializer):
    """Une information et son emplacement, depuis le coin en haut à gauche."""

    key = serializers.ChoiceField(choices=ZoneKey.choices)
    side = serializers.ChoiceField(choices=TemplatePage.Side.choices, default="front")
    x = Millimetres()
    y = Millimetres()
    width = Millimetres(minimum=2)
    height = Millimetres(minimum=2)
    size = serializers.IntegerField(min_value=5, max_value=48, default=11, help_text="En points.")
    bold = serializers.BooleanField(default=False)
    align = serializers.ChoiceField(choices=["left", "center", "right"], default="left")
    color = serializers.RegexField(_COLOR, default="#032b61")
    cover = serializers.RegexField(
        _COLOR,
        default=None,
        allow_null=True,
        help_text="Couleur qui efface ce qui est sous la zone ; `null` : rien n'est effacé.",
    )
    # Tableau des notes seulement.
    columns = MarkColumnSerializer(many=True, required=False, max_length=len(MarkColumn))
    header = serializers.BooleanField(required=False)
    borders = serializers.BooleanField(required=False)
    row_height = Millimetres(minimum=3, maximum=30, required=False)

    _MARKS = {"header": True, "borders": True, "row_height": 7.0}

    def validate(self, zone):
        if zone["key"] == ZoneKey.MASK and zone["cover"] is None:
            raise serializers.ValidationError({"cover": ["Un cache a besoin d'une couleur."]})
        if zone["key"] != ZoneKey.MARKS:
            return {k: v for k, v in zone.items() if k != "columns" and k not in self._MARKS}
        columns = zone.get("columns")
        if not columns:
            raise serializers.ValidationError({"columns": ["Choisissez au moins une colonne."]})
        keys = [column["key"] for column in columns]
        if len(keys) != len(set(keys)):
            raise serializers.ValidationError({"columns": ["Une colonne est en double."]})
        # Le tableau a la largeur de ses colonnes.
        width = round(sum(column["width"] for column in columns), 1)
        return {**self._MARKS, **zone, "columns": [dict(c) for c in columns], "width": width}


class TemplatePageSerializer(serializers.Serializer):
    side = serializers.ChoiceField(choices=TemplatePage.Side.choices)
    url = serializers.SerializerMethodField(help_text="Image protégée par le jeton.")

    def get_url(self, page) -> str:
        return f"/api/document-templates/{page.template_id}/pages/{page.side}/"


class DocumentTemplateSerializer(serializers.ModelSerializer):
    """`zones` : le brouillon. `missing_zones` : à placer avant de pouvoir l'utiliser."""

    zones = ZoneSerializer(many=True, max_length=MAX_ZONES, required=False)
    pages = TemplatePageSerializer(many=True, read_only=True)
    missing_zones = serializers.SerializerMethodField()
    has_unused_changes = serializers.SerializerMethodField(
        help_text="Le brouillon a changé depuis la mise en service."
    )

    class Meta:
        model = DocumentTemplate
        fields = [
            "id",
            "kind",
            "name",
            "width",
            "height",
            "pages",
            "zones",
            "missing_zones",
            "is_used",
            "has_unused_changes",
            "created_at",
        ]
        read_only_fields = ["id", "kind", "width", "height", "is_used", "created_at"]
        extra_kwargs = {"name": {"required": False}}

    @extend_schema_field(serializers.ListField(child=serializers.ChoiceField(ZoneKey.choices)))
    def get_missing_zones(self, template):
        return missing_zones(template.kind, template.zones)

    def get_has_unused_changes(self, template) -> bool:
        latest = next(iter(template.versions.all()), None)
        return template.is_used and latest is not None and latest.zones != template.zones

    def validate_zones(self, zones):
        zones = [dict(zone) for zone in zones]
        sides = {page.side for page in self.instance.pages.all()}
        if error := zone_errors(self.instance, zones, sides):
            raise serializers.ValidationError(error)
        return zones

    def update(self, template, data):
        for name, value in data.items():
            setattr(template, name, value)
        template.save(update_fields=[*data, "updated_at"])
        return template


class TemplateImportSerializer(serializers.Serializer):
    """PDF, PNG ou JPEG, 4 Mo au plus en tout. Le document peut être déjà rempli."""

    kind = serializers.ChoiceField(choices=Kind.choices)
    name = serializers.CharField(max_length=60, required=False)
    file = serializers.FileField()
    back = serializers.FileField(required=False, help_text="Verso d'une carte.")


class StandardDocumentSerializer(serializers.Serializer):
    kind = serializers.ChoiceField(choices=Kind.choices)


class CardsPrintSerializer(serializers.Serializer):
    classroom = serializers.UUIDField()
    students = serializers.ListField(
        child=serializers.UUIDField(),
        required=False,
        max_length=200,
        help_text="Vide : toute la classe.",
    )
    both_sides = serializers.BooleanField(default=False)
    per_page = serializers.ChoiceField(choices=[10, 8], default=10)
    crop_marks = serializers.BooleanField(default=True)
