"""Serializer du contexte scolaire."""

from rest_framework import serializers

from .levels import LevelSerializer
from .sequences import SequenceSerializer
from .years import AcademicYearSerializer


class AcademicContextSerializer(serializers.Serializer):
    """Serializer pour le contexte scolaire global (/api/academics/context/)."""

    active_year = AcademicYearSerializer(allow_null=True)
    sequences = SequenceSerializer(many=True)
    current_sequence = SequenceSerializer(allow_null=True)
    levels = LevelSerializer(many=True)
