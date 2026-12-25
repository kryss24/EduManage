"""Une classe publiée et une classe soumise par école ; les autres sont ouvertes."""

import datetime

from apps.accounts.models import User
from apps.grades.api.workflow_services import Action, apply_transition
from apps.grades.models import ClassroomSequence, ReportCard

from .context import DemoContext


def seed_grade_workflow(ctx: DemoContext, classrooms, sequence):
    if ClassroomSequence.objects.for_school(ctx.school).exists():
        return  # déjà en place, et une publication est définitive
    director = User.objects.get(email=f"admin@{ctx.config['domain']}")
    published, submitted = classrooms[:2]
    steps = [
        (published, Action.SUBMITTED),
        (submitted, Action.SUBMITTED),
        (published, Action.VALIDATED),
        (published, Action.PUBLISHED),
    ]
    start = datetime.datetime.combine(sequence.end_date, datetime.time(8), tzinfo=datetime.UTC)
    for day, (classroom, action) in enumerate(steps, start=1):
        teacher = classroom.subjects.select_related("teacher__user").first().teacher.user
        user = teacher if action == Action.SUBMITTED else director
        moment = start + datetime.timedelta(days=day)
        apply_transition(classroom, sequence, action, user, now=moment)
    ctx.summary["report_cards"] += ReportCard.objects.for_school(ctx.school).count()
