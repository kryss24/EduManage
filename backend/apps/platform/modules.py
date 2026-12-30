"""Modules de l'application, comme dans `frontend/src/config/modules.ts` (un test compare)."""

from django.db import models


class Module(models.TextChoices):
    STUDENTS = "students", "Élèves et classes"
    TEACHERS = "teachers", "Enseignants et matières"
    TIMETABLE = "timetable", "Emploi du temps"
    ATTENDANCE = "attendance", "Présences"
    GRADES = "grades", "Saisie des notes"
    OFFLINE_GRADES = "offline_grades", "Notes sans réseau"
    REPORT_CARDS = "report_cards", "Bulletins"
    PAYMENTS = "payments", "Pension et reçus"
    SALARIES = "salaries", "Salaires"
    FINANCIAL_REPORTS = "financial_reports", "Rapports financiers"
    PARENT_SPACE = "parent_space", "Espace parent"
    NOTICES = "notices", "Mots aux parents"
    SUPPORT_REQUESTS = "support_requests", "Demandes des parents"
    SCHOOL_LOGO = "school_logo", "Logo de l'école"
    REPORT_CARD_TEMPLATE = "report_card_template", "Bulletin personnalisé"
    STUDENT_CARDS = "student_cards", "Cartes d'élève"
    HONOR_ROLL = "honor_roll", "Tableaux d'honneur"


# Prévu, pas encore dans l'application : aucun usage à mesurer.
COMING_SOON: set[Module] = set()
MEASURED_MODULES = [module for module in Module if module not in COMING_SOON]
