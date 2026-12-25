"""Routage des notes, sous /api/."""

from django.urls import path

from .views import GradeRecordViewSet, GradeViewSet
from .workflow_views import GradeWorkflowViewSet, ReportCardViewSet

urlpatterns = [
    path(
        "grades/grid/",
        GradeViewSet.as_view({"get": "grid", "put": "save_grid"}),
        name="grade-grid",
    ),
    path(
        "grades/subject-statuses/",
        GradeViewSet.as_view({"get": "subject_statuses"}),
        name="grade-subject-statuses",
    ),
    path("grades/records/", GradeRecordViewSet.as_view({"get": "list"}), name="grade-records"),
    path(
        "students/<uuid:student_id>/grades/",
        GradeViewSet.as_view({"get": "student_grades"}),
        name="student-grades",
    ),
    path(
        "classrooms/<uuid:classroom_id>/grades-summary/",
        GradeViewSet.as_view({"get": "classroom_summary"}),
        name="classroom-grades-summary",
    ),
    path("grades/workflow/", GradeWorkflowViewSet.as_view({"get": "list"}), name="grade-workflow"),
    path(
        "grades/workflow/detail/",
        GradeWorkflowViewSet.as_view({"get": "review"}),
        name="grade-workflow-detail",
    ),
    path(
        "grades/workflow/submit/",
        GradeWorkflowViewSet.as_view({"post": "submit"}),
        name="grade-workflow-submit",
    ),
    path(
        "grades/workflow/validate/",
        GradeWorkflowViewSet.as_view({"post": "validate_grades"}),
        name="grade-workflow-validate",
    ),
    path(
        "grades/workflow/return/",
        GradeWorkflowViewSet.as_view({"post": "return_grades"}),
        name="grade-workflow-return",
    ),
    path(
        "grades/workflow/publish/",
        GradeWorkflowViewSet.as_view({"post": "publish"}),
        name="grade-workflow-publish",
    ),
    path("report-cards/", ReportCardViewSet.as_view({"get": "list"}), name="report-cards"),
    path(
        "report-cards/<uuid:pk>/",
        ReportCardViewSet.as_view({"get": "retrieve"}),
        name="report-card-detail",
    ),
]
