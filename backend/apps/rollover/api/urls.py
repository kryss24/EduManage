"""Routage de l'assistant d'année, sous /api/."""

from django.urls import path

from .views import VacantPostViewSet, YearPlanViewSet


def _view(**actions):
    return YearPlanViewSet.as_view(actions)


_PLAN = "year-plans/<uuid:pk>/"

urlpatterns = [
    path("year-plans/", _view(get="list", post="start"), name="year-plans"),
    path(_PLAN, _view(get="retrieve", patch="save", delete="abandon"), name="year-plan"),
    path(f"{_PLAN}create/", _view(post="create_year"), name="year-plan-create"),
    path(f"{_PLAN}pupils/", _view(get="pupils"), name="year-plan-pupils"),
    path(
        f"{_PLAN}pupils/<uuid:student_id>/",
        _view(put="decide", delete="undo"),
        name="year-plan-pupil",
    ),
    path(f"{_PLAN}enroll/", _view(post="enroll"), name="year-plan-enroll"),
    path("vacant-posts/", VacantPostViewSet.as_view({"get": "list"}), name="vacant-posts"),
]
