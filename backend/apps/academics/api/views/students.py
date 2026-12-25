"""Vues des élèves."""

from django.http import HttpResponse
from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiResponse, extend_schema, extend_schema_view
from rest_framework import filters, status
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound
from rest_framework.permissions import IsAuthenticated
from rest_framework.renderers import JSONRenderer
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle
from rest_framework.viewsets import ReadOnlyModelViewSet

from apps.academics.models import Student
from apps.academics.photo_processing import PhotoError
from apps.academics.photo_storage import photo_storage
from apps.accounts.features import AccessLevel
from apps.accounts.permissions import HasFeatureAccess
from apps.accounts.scoping import students_visible_to
from apps.core.filters import StrictOrderingFilter
from apps.core.pagination import StandardPagination
from apps.core.tenancy import SchoolIsActive, TenantScopedViewSetMixin

from ..filters import StudentFilter
from ..serializers import (
    AttachGuardianSerializer,
    PhotoUploadSerializer,
    PhotoUrlSerializer,
    StudentDetailSerializer,
    StudentGuardianSerializer,
    StudentListSerializer,
    StudentWriteSerializer,
    StudentWrittenSerializer,
)
from ..services import (
    attach_guardian,
    create_student,
    delete_photo,
    delete_student,
    detach_guardian,
    save_photo,
    update_student,
)
from ..student_queries import with_student_details

_WRITE_ACTIONS = [
    "create",
    "partial_update",
    "destroy",
    "upload_photo",
    "remove_photo",
    "guardians",
    "remove_guardian",
]


class PhotoRenderer(JSONRenderer):
    """Accepte `Accept: image/*` ; l'image elle-même est renvoyée telle quelle."""

    media_type = "image/*"
    format = "image"


@extend_schema_view(
    list=extend_schema(summary="Lister les élèves", responses=StudentListSerializer(many=True)),
    retrieve=extend_schema(summary="Fiche d'un élève", responses=StudentDetailSerializer),
)
class StudentViewSet(TenantScopedViewSetMixin, ReadOnlyModelViewSet):
    """Élèves : la direction gère tout, l'enseignant voit ses classes, le parent
    ses enfants."""

    queryset = Student.objects.none()
    permission_classes = [IsAuthenticated, SchoolIsActive, HasFeatureAccess]
    feature = "students"
    feature_required_levels = dict.fromkeys(_WRITE_ACTIONS, AccessLevel.ADMIN)
    pagination_class = StandardPagination
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, StrictOrderingFilter]
    filterset_class = StudentFilter
    search_fields = [
        "first_name",
        "last_name",
        "matricule",
        "student_guardians__guardian__first_name",
        "student_guardians__guardian__last_name",
        "student_guardians__guardian__phone",
    ]
    ordering_fields = ["last_name", "first_name", "matricule", "created_at"]
    ordering = ["last_name", "first_name"]

    def get_serializer_class(self):
        return StudentListSerializer if self.action == "list" else StudentDetailSerializer

    def get_throttles(self):
        # Une page de liste demande jusqu'à cent photos : limite à part.
        if self.action != "photo":
            return super().get_throttles()
        self.throttle_scope = "student_photo"
        return [t for t in super().get_throttles() if not isinstance(t, UserRateThrottle)]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Student.objects.none()
        return students_visible_to(self.request.user, school=self.get_scoped_school())

    def filter_queryset(self, queryset):
        if self.action not in ("list", "retrieve"):
            return queryset
        queryset = super().filter_queryset(queryset)
        # `id` départage les homonymes : sans lui, la pagination peut en sauter.
        queryset = queryset.order_by(*queryset.query.order_by, "id")
        return with_student_details(
            queryset,
            self.request.user,
            year_id=self.request.query_params.get("academic_year"),
            with_teachers=self.action == "retrieve",
        )

    def _written(self, student, warnings, status_code):
        """Fiche complète relue après écriture, avec les avertissements."""
        queryset = with_student_details(
            Student.objects.filter(pk=student.pk), self.request.user, with_teachers=True
        )
        data = self.get_serializer(queryset.get()).data
        return Response({**data, "warnings": warnings}, status=status_code)

    def _validated(self, serializer_class, instance=None):
        serializer = serializer_class(
            instance,
            data=self.request.data,
            partial=instance is not None,
            context={**self.get_serializer_context(), "school": self.get_scoped_school()},
        )
        serializer.is_valid(raise_exception=True)
        return serializer.validated_data

    @extend_schema(
        summary="Inscrire un élève avec ses tuteurs",
        request=StudentWriteSerializer,
        responses={201: StudentWrittenSerializer},
    )
    def create(self, request):
        data = self._validated(StudentWriteSerializer)
        student, warnings = create_student(self.get_scoped_school(), data, request)
        return self._written(student, warnings, status.HTTP_201_CREATED)

    @extend_schema(
        summary="Modifier un élève, sa classe ou ses tuteurs",
        request=StudentWriteSerializer(partial=True),
        responses=StudentWrittenSerializer,
    )
    def partial_update(self, request, pk=None):
        student = self.get_object()
        data = self._validated(StudentWriteSerializer, student)
        student, warnings = update_student(student, data, request)
        return self._written(student, warnings, status.HTTP_200_OK)

    @extend_schema(summary="Supprimer un élève sans historique", responses={204: None})
    def destroy(self, request, pk=None):
        delete_student(self.get_object(), request)
        return Response(status=status.HTTP_204_NO_CONTENT)

    @extend_schema(
        summary="Photo de l'élève (image JPEG, jeton obligatoire)",
        responses={(200, "image/jpeg"): OpenApiResponse(OpenApiTypes.BINARY)},
    )
    @action(detail=True, methods=["get"], renderer_classes=[JSONRenderer, PhotoRenderer])
    def photo(self, request, pk=None):
        photo = photo_storage.load(self.get_object())
        if photo is None:
            raise NotFound("Cet élève n'a pas de photo.")
        response = HttpResponse(photo.data, content_type=photo.content_type)
        response["Cache-Control"] = "private, max-age=300"
        response["X-Content-Type-Options"] = "nosniff"
        response["Content-Disposition"] = "inline"
        return response

    @extend_schema(
        summary="Envoyer la photo (PNG ou JPEG, 2 Mo au plus)",
        request={"multipart/form-data": PhotoUploadSerializer},
        responses=PhotoUrlSerializer,
    )
    @photo.mapping.post
    def upload_photo(self, request, pk=None):
        student = self.get_object()
        upload = request.FILES.get("photo")
        if upload is None:
            raise PhotoError("Aucun fichier image fourni.")
        save_photo(student, upload, request)
        fresh = with_student_details(Student.objects.filter(pk=student.pk), request.user).get()
        return Response({"photo_url": StudentListSerializer().get_photo_url(fresh)})

    @extend_schema(summary="Supprimer la photo", responses={204: None})
    @photo.mapping.delete
    def remove_photo(self, request, pk=None):
        delete_photo(self.get_object(), request)
        return Response(status=status.HTTP_204_NO_CONTENT)

    @extend_schema(
        summary="Rattacher un tuteur",
        request=AttachGuardianSerializer,
        responses={201: StudentGuardianSerializer},
    )
    @action(detail=True, methods=["post"])
    def guardians(self, request, pk=None):
        student = self.get_object()
        link, warnings = attach_guardian(
            student, self._validated(AttachGuardianSerializer), request
        )
        data = {**StudentGuardianSerializer(link).data, "warnings": warnings}
        return Response(data, status=status.HTTP_201_CREATED)

    @extend_schema(summary="Retirer un tuteur", responses={204: None})
    @action(detail=True, methods=["delete"], url_path="guardians/(?P<guardian_id>[0-9a-fA-F-]{36})")
    def remove_guardian(self, request, pk=None, guardian_id=None):
        detach_guardian(self.get_object(), guardian_id, request)
        return Response(status=status.HTTP_204_NO_CONTENT)
