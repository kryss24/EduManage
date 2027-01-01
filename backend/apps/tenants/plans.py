"""Offres commerciales : table unique des limites et des fonctionnalités.

Voir `docs/plans.md` pour les hypothèses de comptage (à valider).
"""

from dataclasses import dataclass

from apps.academics.models import AcademicYear, Classroom, Enrollment
from apps.core.exceptions import BusinessError
from apps.tenants.models import School, SchoolSettings


@dataclass(frozen=True)
class PlanLimits:
    classrooms: int | None  # None : illimité
    students: int | None
    sms_per_month: int | None
    parent_space: bool  # consulter : emploi du temps, notes, paiements
    parent_messages: bool  # mots, demandes et notifications
    logo: bool
    teacher_check_in: bool
    pupil_badges: bool  # QR des cartes d'élève et appel par scan
    automatic_checks: bool  # absences et pointages à vérifier
    hourly_pay: bool  # heures des vacataires et retenues des permanents


PLAN_LIMITS = {
    School.Plan.STARTER: PlanLimits(
        classrooms=6,
        students=200,
        sms_per_month=0,
        parent_space=True,
        parent_messages=False,
        logo=False,
        teacher_check_in=False,
        pupil_badges=False,
        automatic_checks=False,
        hourly_pay=False,
    ),
    School.Plan.STANDARD: PlanLimits(
        classrooms=15,
        students=600,
        sms_per_month=200,
        parent_space=True,
        parent_messages=True,
        logo=True,
        teacher_check_in=True,
        pupil_badges=True,
        automatic_checks=False,
        hourly_pay=False,
    ),
    School.Plan.PREMIUM: PlanLimits(
        classrooms=None,
        students=None,
        sms_per_month=None,
        parent_space=True,
        parent_messages=True,
        logo=True,
        teacher_check_in=True,
        pupil_badges=True,
        automatic_checks=True,
        hourly_pay=True,
    ),
}

_RESOURCES = {
    "classrooms": (Classroom, "classes"),
    "students": (Enrollment, "élèves inscrits"),
}
_FEATURE_LABELS = {
    "parent_space": "l'espace parent",
    "parent_messages": "les échanges avec les parents",
    "logo": "le logo de l'école",
    "teacher_check_in": "le pointage des enseignants",
    "pupil_badges": "le scan des cartes d'élève",
    "automatic_checks": "les contrôles automatiques",
    "hourly_pay": "la paie à l'heure validée",
}


def limits_for(school: School) -> PlanLimits:
    return PLAN_LIMITS[school.plan]


def ensure_quota(
    school: School, resource: str, academic_year: AcademicYear | None = None, adding: int = 1
) -> None:
    """Lève 409 `plan_quota_exceeded` si `adding` créations de plus dépassent l'offre.

    À appeler dans la transaction de la création : l'école est verrouillée
    jusqu'à la fin de celle-ci, donc deux créations simultanées ne peuvent pas
    dépasser la limite ensemble. Le comptage porte sur `academic_year`, ou à
    défaut sur l'année active.
    """
    model, label = _RESOURCES[resource]
    # `no_key` : n'entre pas en conflit avec les clés étrangères vers l'école.
    locked = School.objects.select_for_update(no_key=True).get(pk=school.pk)
    limit = getattr(limits_for(locked), resource)
    if limit is None:
        return

    queryset = model.objects.for_school(locked)
    if academic_year is not None:
        queryset = queryset.filter(academic_year=academic_year)
    else:
        queryset = queryset.filter(academic_year__is_active=True)

    if resource == "students":
        # Un élève parti (désactivé) libère sa place.
        queryset = queryset.filter(student__is_active=True)

    if queryset.count() + adding > limit:
        raise BusinessError(
            f"L'offre {locked.get_plan_display()} est limitée à {limit} {label} par année "
            "scolaire. Passez à une offre supérieure pour en ajouter.",
            code="plan_quota_exceeded",
        )


def ensure_feature(school: School, feature: str) -> None:
    """Lève 403 `plan_feature_unavailable` si l'offre n'inclut pas `feature`."""
    if not getattr(limits_for(school), feature):
        raise BusinessError(
            f"L'offre {school.get_plan_display()} n'inclut pas {_FEATURE_LABELS[feature]}.",
            code="plan_feature_unavailable",
            status_code=403,
        )


def check_in_active(school: School, settings: SchoolSettings) -> bool:
    """Une école qui revient à une offre inférieure garde son réglage, sans effet."""
    return settings.check_in_enabled and limits_for(school).teacher_check_in
