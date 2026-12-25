"""Refus métier partagés par les services du module."""

from __future__ import annotations

from rest_framework import status
from rest_framework.exceptions import APIException

from apps.academics.models import AcademicYear


class YearArchivedError(APIException):
    """Refus d'écriture ou de suppression sur une année scolaire archivée."""

    status_code = status.HTTP_409_CONFLICT
    default_detail = "Cette année scolaire est archivée et ne peut plus être modifiée."
    default_code = "year_archived"

    def __init__(self, detail: str | None = None, code: str | None = None):
        super().__init__(detail=detail or self.default_detail, code=code or self.default_code)
        # Assure la présence de {"detail": "...", "code": "year_archived"} dans le corps JSON
        self.detail = {"detail": str(detail or self.default_detail), "code": self.default_code}


class AcademicConflictError(APIException):
    """Conflit métier (ressources rattachées, contrainte d'état) -> 409."""

    status_code = status.HTTP_409_CONFLICT
    default_detail = "L'opération demandée entre en conflit avec l'état actuel des données."
    default_code = "conflict"

    def __init__(self, detail: str | None = None, code: str | None = None):
        super().__init__(detail=detail or self.default_detail, code=code or self.default_code)
        self.detail = {
            "detail": str(detail or self.default_detail),
            "code": code or self.default_code,
        }


def check_year_not_archived(year: AcademicYear | None) -> None:
    """Lève YearArchivedError (409) si l'année scolaire est archivée."""
    if year is not None and year.is_archived:
        raise YearArchivedError()
