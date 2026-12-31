"""Constantes et tirages des données de démonstration."""

from datetime import date
from decimal import Decimal

from apps.academics.models import Gender

RNG_SEED = 20252026

LEVELS = [("CP1", 1), ("CP2", 2), ("CE1", 3), ("CE2", 4), ("CM1", 5), ("CM2", 6)]

FRENCH_SUBJECTS = [
    ("Français", 4),
    ("Mathématiques", 4),
    ("Sciences", 2),
    ("Histoire-Géographie", 2),
    ("Éducation civique", 1),
]
ENGLISH_SUBJECTS = [("English Language", 2), ("Literature", 1)]

# Six séquences non chevauchantes comprises dans l'année scolaire 2025-2026.
SEQUENCE_DATES = [
    (date(2025, 9, 1), date(2025, 10, 24)),
    (date(2025, 10, 27), date(2025, 12, 19)),
    (date(2026, 1, 5), date(2026, 2, 13)),
    (date(2026, 2, 16), date(2026, 3, 27)),
    (date(2026, 3, 30), date(2026, 5, 8)),
    (date(2026, 5, 11), date(2026, 6, 30)),
]

STUDENTS_PER_CLASSROOM = 15
GUARDIANS_PER_SCHOOL = 10

FIRST_NAMES_MALE = (
    "Jean Paul Pierre Emmanuel Joseph Samuel Patrick Eric Christian Michel Arnaud Yannick "
    "Hervé Boris Franck Alain Serge Thierry Gaston Blaise"
).split()
FIRST_NAMES_FEMALE = (
    "Marie Grace Esther Chantal Brenda Carine Sandrine Pauline Nadège Rosine Aurélie "
    "Yvonne Clarisse Honorine Delphine Francine Josiane Linda Vanessa Odette"
).split()
LAST_NAMES = (
    "Nkomo Mballa Ngo Fotso Kamga Tchoumi Biyong Ewane Nguema Essomba Ateba Nnomo Talla "
    "Djoumessi Abena Etoundi Bisso Nkeng Mendomo Ngassa Tabi Wandji Zang Moukouri Fouda"
).split()

SCHOOLS_CONFIG = [
    {
        "name": "[DEMO] École Les Palmiers",
        "city": "Douala",
        "code": "A",
        "domain": "ecole-demo-a.test",
        "logo": True,
        "extra_cm2_classroom": True,
        "settings": {
            "address": "Rue des Palmiers, Akwa",
            "phone": "+237 233421567",
            "email": "contact@ecole-demo-a.test",
            "head_name": "Marie Fotso",
            "head_title": "Directrice",
            "default_class_capacity": 45,
            "grade_step": Decimal("0.5"),
            "overdue_grace_days": 5,
            "receipt_footer": "Merci de conserver ce reçu.",
            "check_in_enabled": True,
            "check_in_since": date(2026, 1, 12),
        },
    },
    {
        "name": "[DEMO] École Horizon",
        "city": "Yaoundé",
        "code": "B",
        "domain": "ecole-demo-b.test",
        "extra_cm2_classroom": False,
    },
]


def slugify_simple(text):
    replacements = {
        "é": "e",
        "è": "e",
        "ê": "e",
        "à": "a",
        "â": "a",
        "î": "i",
        "ï": "i",
        "ô": "o",
        "û": "u",
        "ù": "u",
        "ç": "c",
        "ö": "o",
        "ü": "u",
    }
    lowered = text.lower()
    for accented, plain in replacements.items():
        lowered = lowered.replace(accented, plain)
    return "".join(c if c.isalnum() else "-" for c in lowered).strip("-")


def make_phone(n):
    return f"+237 6{n:08d}"


def random_name(rng, gender):
    first_names = FIRST_NAMES_MALE if gender == Gender.MALE else FIRST_NAMES_FEMALE
    return rng.choice(first_names), rng.choice(LAST_NAMES)


def random_grade_value(rng):
    raw = rng.gauss(12, 3)
    rounded = round(raw * 2) / 2
    rounded = max(0.0, min(20.0, rounded))
    return Decimal(str(rounded)).quantize(Decimal("0.01"))
