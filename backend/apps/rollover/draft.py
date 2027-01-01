"""Réponses proposées au départ, d'après l'année en cours."""

from __future__ import annotations

import datetime

from apps.academics.models import AcademicYear, Classroom, ClassroomTeacher
from apps.tenants.school_settings import get_school_settings


def shift_years(date: datetime.date, years: int = 1) -> datetime.date:
    try:
        return date.replace(year=date.year + years)
    except ValueError:  # 29 février
        return date.replace(year=date.year + years, day=28)


def _dates(item) -> dict:
    return {"start_date": shift_years(item.start_date), "end_date": shift_years(item.end_date)}


def _class_answers(year: AcademicYear) -> dict:
    classrooms = Classroom.objects.filter(academic_year=year).select_related("level")
    posts = ClassroomTeacher.objects.filter(classroom__academic_year=year, teacher__is_active=True)
    teachers = {(post.classroom_id, post.section): post.teacher_id for post in posts}
    classrooms = list(classrooms.order_by("level__order", "name"))
    return {
        "classes": [
            {
                "key": str(item.id),
                "source": item.id,
                "name": item.name,
                "level": item.level_id,
                "capacity": item.capacity,
                "kept": True,
            }
            for item in classrooms
        ],
        "posts": [
            {
                "classroom": str(item.id),
                "section": section,
                "teacher": teachers.get((item.id, section)),
            }
            for item in classrooms
            for section in ("FR", "EN")
        ],
    }


def classes_by_name(source: AcademicYear, year: AcademicYear) -> dict:
    """Classes d'une année créée à la main, rapprochées de l'ancienne par leur nom."""
    old = {item.name.lower(): str(item.pk) for item in source.classrooms.all()}
    return {str(item.pk): old.get(item.name.lower()) for item in year.classrooms.all()}


def default_answers(source: AcademicYear) -> dict:
    """La réponse conseillée à chaque question."""
    dates = _dates(source)
    sequences = [_dates(item) for item in source.sequences.order_by("number")]
    threshold = get_school_settings(source.school).pass_threshold
    return {
        "label": f"{dates['start_date'].year}-{dates['end_date'].year}",
        **dates,
        "keep_sequences": len(sequences) == 6,
        "sequences": sequences if len(sequences) == 6 else [],
        "keep_classes": True,
        **_class_answers(source),
        "keep_subjects": True,
        "keep_teachers": True,
        "keep_timetable": True,
        "fees": "SAME",
        "raise_value": 0,
        "raise_unit": "PERCENT",
        "fee_amounts": [],
        "shift_due_dates": True,
        "due_dates": [],
        "keep_debts": True,
        "promotion": "NOW",
        "pass_average": str(threshold),
        "below": "REPEAT",
        "spread": "GROUPS",
        "last_level": "LEAVE",
        "unpaid": "ENROLL",
        "activate": False,
    }
