"""Mots aux parents, sous /api/school-notices/."""

from django.db.models.functions import Coalesce
from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import mixins
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.viewsets import GenericViewSet

from apps.academics.api.services.context import school_today
from apps.accounts.features import AccessLevel
from apps.accounts.models import User
from apps.accounts.permissions import HasFeatureAccess
from apps.communications.audience import Audience
from apps.communications.models import SchoolNotice
from apps.core.pagination import StandardPagination
from apps.core.tenancy import SchoolIsActive, TenantScopedViewSetMixin
from apps.tenants.plans import ensure_feature

from .access import validated
from .notice_serializers import (
    NoticeRejectSerializer,
    NoticeReviewSerializer,
    NoticeWriteSerializer,
    SchoolNoticeSerializer,
)
from .notice_services import (
    create_notice,
    delete_notice,
    publish_notice,
    reject_notice,
    update_notice,
    visible_notices,
)


@extend_schema_view(list=extend_schema(summary="Mots visibles par ce compte"))
class SchoolNoticeViewSet(TenantScopedViewSetMixin, mixins.ListModelMixin, GenericViewSet):
    """L'enseignant propose, la direction valide, le parent lit."""

    queryset = SchoolNotice.objects.none()
    serializer_class = SchoolNoticeSerializer
    permission_classes = [IsAuthenticated, SchoolIsActive, HasFeatureAccess]
    feature = "communications"
    feature_required_levels = {"publish": AccessLevel.ADMIN, "reject": AccessLevel.ADMIN}
    pagination_class = StandardPagination
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["status"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return SchoolNotice.objects.none()
        user, school = self.request.user, self.get_scoped_school()
        if user.role == User.Role.PARENT:
            ensure_feature(school, "parent_space")
        notices = visible_notices(user, school).select_related("classroom", "student", "author")
        return notices.order_by(Coalesce("published_at", "created_at").desc(), "id")

    def filter_queryset(self, queryset):
        return super().filter_queryset(queryset) if self.action == "list" else queryset

    def get_serializer_context(self):
        context = super().get_serializer_context()
        if not getattr(self, "swagger_fake_view", False):
            school = self.get_scoped_school()
            is_parent = self.request.user.role == User.Role.PARENT
            context["today"] = school_today(school)
            context["audience"] = None if is_parent else Audience(school)
        return context

    @extend_schema(
        summary="Écrire un mot",
        request=NoticeWriteSerializer,
        responses={201: SchoolNoticeSerializer},
    )
    def create(self, request):
        data = validated(NoticeWriteSerializer, request.data)
        notice = create_notice(request.user, self.get_scoped_school(), data, request)
        return Response(self.get_serializer(notice).data, status=201)

    @extend_schema(
        summary="Modifier un mot", request=NoticeWriteSerializer, responses=SchoolNoticeSerializer
    )
    def partial_update(self, request, pk=None):
        notice = self.get_object()
        data = validated(NoticeWriteSerializer, request.data, partial=True)
        notice = update_notice(request.user, notice, data, request)
        return Response(self.get_serializer(notice).data)

    @extend_schema(summary="Supprimer un mot", responses={204: None})
    def destroy(self, request, pk=None):
        delete_notice(request.user, self.get_object(), request)
        return Response(status=204)

    @extend_schema(
        summary="Publier le mot tel qu'il a été lu",
        request=NoticeReviewSerializer,
        responses=SchoolNoticeSerializer,
    )
    def publish(self, request, pk=None):
        notice = self.get_object()
        version = validated(NoticeReviewSerializer, request.data)["updated_at"]
        return Response(self.get_serializer(publish_notice(notice, version, request)).data)

    @extend_schema(
        summary="Refuser un mot, avec un motif",
        request=NoticeRejectSerializer,
        responses=SchoolNoticeSerializer,
    )
    def reject(self, request, pk=None):
        notice = self.get_object()
        data = validated(NoticeRejectSerializer, request.data)
        notice = reject_notice(notice, data["updated_at"], data["reason"], request)
        return Response(self.get_serializer(notice).data)
