"""Routage des notes, sous /api/."""

from django.urls import path

from .views import GradeRecordViewSet, GradeViewSet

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
]
