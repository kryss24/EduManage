"""Recopie des matières et des cours d'une classe dans celle de l'année suivante."""

from __future__ import annotations

from apps.academics.models import Classroom, Subject, Teacher
from apps.scheduling.models import TimetableEntry

from .models import VacantPost


def source_subjects(source_id, section: str):
    return Subject.objects.filter(classroom=source_id, teacher__language_section=section)


def source_lessons(source_id, section: str):
    return TimetableEntry.objects.filter(
        classroom=source_id, subject__teacher__language_section=section
    )


class Copier:
    """Un seul par création : il retient les heures déjà prises de l'année."""

    def __init__(self, year):
        self.year = year
        self.classrooms, self.teachers, self.rooms = set(), set(), set()
        self.skipped = 0  # cours non repris
        for entry in TimetableEntry.objects.filter(academic_year=year):
            self._take(entry)

    def _take(self, entry: TimetableEntry) -> None:
        slot = (entry.day, entry.period_id)
        self.classrooms.add((entry.classroom_id, *slot))
        self.teachers.add((entry.teacher_id, *slot))
        if entry.room_id:
            self.rooms.add((entry.room_id, *slot))

    def fill(
        self, classroom: Classroom, source_id, section: str, teacher: Teacher, with_lessons: bool
    ) -> None:
        """Donne à l'enseignant les matières de l'ancienne classe, et leurs cours."""
        known = {name.lower() for name in classroom.subjects.values_list("name", flat=True)}
        copies = {}
        for old in source_subjects(source_id, section):
            if old.name.lower() in known:
                continue
            copies[old.id] = Subject.objects.create(
                school=classroom.school,
                classroom=classroom,
                teacher=teacher,
                name=old.name,
                coefficient=old.coefficient,
            )
        if with_lessons:
            self._copy_lessons(classroom, source_id, section, copies)

    def _copy_lessons(self, classroom: Classroom, source_id, section: str, copies: dict) -> None:
        lessons = []
        for old in source_lessons(source_id, section).select_related("room"):
            subject = copies.get(old.subject_id)
            slot = (old.day, old.period_id)
            # Une classe ou un enseignant ne peut pas avoir deux cours à la même heure.
            if (
                subject is None
                or (classroom.id, *slot) in self.classrooms
                or (subject.teacher_id, *slot) in self.teachers
            ):
                self.skipped += 1
                continue
            room_free = (
                old.room_id and old.room.is_active and (old.room_id, *slot) not in self.rooms
            )
            entry = TimetableEntry(
                school=classroom.school,
                academic_year=self.year,
                classroom=classroom,
                subject=subject,
                teacher_id=subject.teacher_id,
                room_id=old.room_id if room_free else None,
                day=old.day,
                period_id=old.period_id,
            )
            self._take(entry)
            lessons.append(entry)
        TimetableEntry.objects.bulk_create(lessons)


def fill_vacancy(classroom: Classroom, teacher: Teacher) -> None:
    """Un enseignant arrive sur un poste à pourvoir : ses matières l'attendaient."""
    post = VacantPost.objects.filter(classroom=classroom, section=teacher.language_section).first()
    if post is None:
        return
    copier = Copier(classroom.academic_year)
    copier.fill(classroom, post.source_id, post.section, teacher, post.with_lessons)
    post.delete()
