"""Informations qu'une école peut placer sur ses documents, et contrôle des zones.

Une zone est un dictionnaire : `key`, `side`, `x`, `y`, `width`, `height` en millimètres
depuis le coin en haut à gauche, `size` en points, `bold`, `align`, `color`. Le tableau
des notes a en plus `columns` (`key`, `width`), `header`, `borders` et `row_height`.

Le document importé peut être déjà rempli : `cover` est la couleur qui efface ce qui se
trouve sous la zone, ou `None`. La clé `mask` efface sans rien écrire.
"""

from __future__ import annotations

from collections.abc import Iterable

from django.db import models

from .models import DocumentTemplate

Kind = DocumentTemplate.Kind


class ZoneKey(models.TextChoices):
    """Même liste que `frontend/src/config/documentZones.ts`."""

    STUDENT_NAME = "student_name", "Nom et prénom"
    MATRICULE = "matricule", "Matricule"
    CLASSROOM = "classroom", "Classe"
    BIRTH_DATE = "birth_date", "Date de naissance"
    PHOTO = "photo", "Photo"
    MARKS = "marks", "Tableau des notes"
    AVERAGE = "average", "Moyenne"
    RANK = "rank", "Rang"
    APPRECIATION = "appreciation", "Appréciation"
    ABSENCE_HOURS = "absence_hours", "Heures d'absence"
    UNJUSTIFIED_HOURS = "unjustified_hours", "Heures non justifiées"
    LATE_COUNT = "late_count", "Retards"
    SCHOOL_NAME = "school_name", "Nom de l'école"
    SCHOOL_CONTACT = "school_contact", "Adresse et téléphone"
    LOGO = "logo", "Logo"
    YEAR = "year", "Année scolaire"
    PERIOD = "period", "Période"
    ISSUED_ON = "issued_on", "Lieu et date"
    HEAD_SIGNATURE = "head_signature", "Signature de la direction"
    TEACHER_SIGNATURE = "teacher_signature", "Signature de l'enseignant"
    QR_CODE = "qr_code", "QR de l'élève"
    MASK = "mask", "Cache"


class MarkColumn(models.TextChoices):
    SUBJECT = "subject", "Matière"
    TEACHER = "teacher", "Enseignant"
    VALUE = "value", "Note"
    COEFFICIENT = "coefficient", "Coefficient"
    POINTS = "points", "Points"
    CLASS_AVERAGE = "class_average", "Moyenne de la classe"
    APPRECIATION = "appreciation", "Appréciation"


_Z = ZoneKey
_SHARED = {_Z.STUDENT_NAME, _Z.MATRICULE, _Z.CLASSROOM, _Z.PHOTO}
_SHARED |= {_Z.SCHOOL_NAME, _Z.LOGO, _Z.YEAR, _Z.HEAD_SIGNATURE, _Z.MASK}
ALLOWED = {
    Kind.REPORT_CARD: _SHARED
    | {_Z.MARKS, _Z.AVERAGE, _Z.RANK, _Z.APPRECIATION, _Z.PERIOD, _Z.TEACHER_SIGNATURE}
    | {_Z.ABSENCE_HOURS, _Z.UNJUSTIFIED_HOURS, _Z.LATE_COUNT},
    Kind.STUDENT_CARD: _SHARED | {_Z.BIRTH_DATE, _Z.SCHOOL_CONTACT, _Z.QR_CODE},
    Kind.HONOR_ROLL: _SHARED | {_Z.AVERAGE, _Z.RANK, _Z.PERIOD, _Z.ISSUED_ON, _Z.TEACHER_SIGNATURE},
}
SMALLEST_QR = 18  # millimètres : en dessous, certains téléphones ne le lisent pas
# Sans elles, le document ne dirait pas à qui il est, ou ce qu'il annonce.
REQUIRED = {
    Kind.REPORT_CARD: [_Z.STUDENT_NAME, _Z.CLASSROOM, _Z.PERIOD, _Z.MARKS, _Z.AVERAGE],
    Kind.STUDENT_CARD: [_Z.STUDENT_NAME, _Z.MATRICULE, _Z.PHOTO],
    Kind.HONOR_ROLL: [_Z.STUDENT_NAME, _Z.PERIOD],
}


def missing_zones(kind: str, zones: Iterable[dict]) -> list[str]:
    placed = {zone["key"] for zone in zones}
    return [key.value for key in REQUIRED[kind] if key not in placed]


def zone_errors(template: DocumentTemplate, zones: list[dict], sides: set[str]) -> str | None:
    """Premier défaut d'un ensemble de zones déjà validées une à une."""
    keys = [zone["key"] for zone in zones if zone["key"] != ZoneKey.MASK]
    if len(keys) != len(set(keys)):
        return "Une information ne peut être placée qu'une fois."
    for zone in zones:
        label = ZoneKey(zone["key"]).label
        if zone["key"] not in ALLOWED[template.kind]:
            return f"« {label} » n'existe pas sur ce document."
        if zone["side"] not in sides:
            return f"« {label} » est sur une face que ce modèle n'a pas."
        if zone["key"] == ZoneKey.QR_CODE and min(zone["width"], zone["height"]) < SMALLEST_QR:
            return f"« {label} » doit faire au moins {SMALLEST_QR} mm de côté."
        # Un dixième de millimètre de tolérance : l'écran arrondit.
        if (
            zone["x"] + zone["width"] > template.width + 0.1
            or zone["y"] + zone["height"] > template.height + 0.1
        ):
            return f"« {label} » dépasse du document."
    return None
