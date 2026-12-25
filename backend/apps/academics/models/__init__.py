"""Calendrier scolaire, structure (niveaux/classes/matières) et personnes.

Les calculs de moyennes/rangs, le workflow de validation des notes et les
bulletins ne font pas partie de ce ticket (voir `docs/modele-donnees.md`).
"""

from .calendar import AcademicYear, Sequence
from .people import Enrollment, Gender, Guardian, Relationship, Student, StudentGuardian
from .structure import Classroom, Level
from .student_records import MatriculeCounter, StudentPhoto
from .teaching import ClassroomTeacher, LanguageSection, Subject, Teacher

__all__ = [
    "MatriculeCounter",
    "StudentPhoto",
    "AcademicYear",
    "Classroom",
    "ClassroomTeacher",
    "Enrollment",
    "Gender",
    "Guardian",
    "LanguageSection",
    "Level",
    "Relationship",
    "Sequence",
    "Student",
    "StudentGuardian",
    "Subject",
    "Teacher",
]
