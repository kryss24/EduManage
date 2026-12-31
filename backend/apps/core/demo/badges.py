"""Cartes d'élève de démonstration : une par élève inscrit, comme après une impression."""

from apps.academics.models import Enrollment
from apps.badges.models import PupilCard

from .context import DemoContext


def seed_badges(ctx: DemoContext) -> None:
    enrollments = Enrollment.objects.filter(school=ctx.school, academic_year__is_active=True)
    for enrollment in enrollments.order_by("pk"):
        ctx.get_or_create(
            PupilCard,
            "pupil_cards",
            {},
            student_id=enrollment.student_id,
            academic_year_id=enrollment.academic_year_id,
            replaced_at=None,
        )
