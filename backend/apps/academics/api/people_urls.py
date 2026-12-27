"""Routage des élèves, tuteurs, enseignants et matières, directement sous /api/."""

from django.urls import path
from rest_framework.routers import SimpleRouter

from .views import (
    ClassroomTeacherViewSet,
    GuardianViewSet,
    StudentViewSet,
    SubjectViewSet,
    TeacherSchoolViewSet,
    TeacherViewSet,
)

router = SimpleRouter()
router.register("students", StudentViewSet, basename="student")
router.register("guardians", GuardianViewSet, basename="guardian")
router.register("teachers", TeacherViewSet, basename="teacher")
router.register("subjects", SubjectViewSet, basename="subject")

urlpatterns = [
    path(
        "teacher/schools/",
        TeacherSchoolViewSet.as_view({"get": "retrieve"}),
        name="teacher-schools",
    ),
    path(
        "teacher/school-requests/<uuid:pk>/accept/",
        TeacherSchoolViewSet.as_view({"post": "accept"}),
        name="teacher-school-request-accept",
    ),
    path(
        "teacher/school-requests/<uuid:pk>/refuse/",
        TeacherSchoolViewSet.as_view({"post": "refuse"}),
        name="teacher-school-request-refuse",
    ),
    path(
        "classrooms/<uuid:classroom_id>/teachers/",
        ClassroomTeacherViewSet.as_view({"get": "list", "post": "create"}),
        name="classroom-teachers",
    ),
    path(
        "classrooms/<uuid:classroom_id>/teachers/<uuid:assignment_id>/",
        ClassroomTeacherViewSet.as_view({"delete": "destroy"}),
        name="classroom-teacher-detail",
    ),
    path(
        "classrooms/<uuid:classroom_id>/teachers/<uuid:assignment_id>/replace/",
        ClassroomTeacherViewSet.as_view({"post": "replace"}),
        name="classroom-teacher-replace",
    ),
    *router.urls,
]
