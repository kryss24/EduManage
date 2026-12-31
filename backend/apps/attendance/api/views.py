"""Présences : l'enseignant fait l'appel, la direction corrige et justifie."""

from django.utils import timezone
from drf_spectacular.helpers import forced_singular_serializer
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse, extend_schema
from rest_framework import status
from rest_framework.exceptions import NotFound
from rest_framework.permissions import IsAuthenticated
from rest_framework.renderers import JSONRenderer
from rest_framework.response import Response
from rest_framework.viewsets import GenericViewSet

from apps.accounts.features import AccessLevel
from apps.accounts.permissions import HasFeatureAccess
from apps.attendance.models import Absence, JustificationProof, RollCall
from apps.attendance.queries import absence_rows, justification_rows, pupil_marks
from apps.badges.readings import with_cards
from apps.core.files import ImageRenderer, JsonErrorsMixin, image_response
from apps.core.idempotency import HEADER, get_idempotency_key, run_idempotent
from apps.core.openapi import ERROR_BODY
from apps.core.pagination import StandardPagination
from apps.core.tenancy import SchoolIsActive, TenantScopedViewSetMixin
from apps.grades.api.gradebook import class_roster
from apps.tenants.school_settings import get_school_settings

from .justification_services import decide, justify
from .serializers import (
    PROOF_RESPONSE,
    AbsenceQuerySerializer,
    AbsenceSerializer,
    CorrectionWriteSerializer,
    DayQuerySerializer,
    DaySerializer,
    DecisionSerializer,
    JustificationSerializer,
    JustificationWriteSerializer,
    RollCallWriteSerializer,
    SheetQuerySerializer,
    SheetSerializer,
)
from .services import (
    close_roll_call,
    correct_roll_call,
    find_slot,
    is_direction,
    pupils_of,
    requested_day,
    roll_call_clock,
    visible_slots,
)

CONFLICT = OpenApiResponse(ERROR_BODY, "Refus, voir `code`")


class AttendanceViewSet(TenantScopedViewSetMixin, GenericViewSet):
    permission_classes = [IsAuthenticated, SchoolIsActive, HasFeatureAccess]
    feature = "attendance"
    filter_backends = []

    def _validated(self, serializer_class, data=None):
        serializer = serializer_class(
            data=self.request.data if data is None else data,
            context=self.get_serializer_context(),
        )
        serializer.is_valid(raise_exception=True)
        return dict(serializer.validated_data)


class RollCallViewSet(AttendanceViewSet):
    queryset = RollCall.objects.select_related("classroom", "school", "done_by")
    serializer_class = DaySerializer
    pagination_class = None
    feature_required_levels = {"correct": AccessLevel.ADMIN}

    def _context(self) -> dict:
        school = self.get_scoped_school()
        now = roll_call_clock(school, get_school_settings(school))
        return {**self.get_serializer_context(), "now": now}

    def _sheet(self, slot, code=status.HTTP_200_OK):
        roll_call = slot.roll_call
        pupils = pupils_of(roll_call) if roll_call else class_roster(slot.classroom)
        corrections = []
        if roll_call and is_direction(self.request.user):
            corrections = roll_call.corrections.select_related("student", "corrected_by")
        settings = get_school_settings(self.get_scoped_school())
        data = {
            "slot": slot,
            "late_after_minutes": settings.late_after_minutes,
            "server_time": timezone.now(),
            "pupils": with_cards(pupil_marks(pupils, roll_call), slot.classroom, roll_call),
            "corrections": corrections,
        }
        return Response(SheetSerializer(data, context=self._context()).data, status=code)

    def _slot(self, data):
        school = self.get_scoped_school()
        place = (data["classroom"], data["date"], data["start_time"])
        return find_slot(school, get_school_settings(school), self.request.user, *place)

    def _slot_of(self, roll_call: RollCall):
        return self._slot(
            {
                "classroom": roll_call.classroom,
                "date": roll_call.date,
                "start_time": roll_call.start_time,
            }
        )

    @extend_schema(
        summary="Appels d'une journée, faits et à faire",
        parameters=[DayQuerySerializer],
        responses=forced_singular_serializer(DaySerializer),
    )
    def list(self, request):
        query = self._validated(DayQuerySerializer, request.query_params)
        school = self.get_scoped_school()
        day = requested_day(school, query.get("date"))
        slots = visible_slots(school, get_school_settings(school), day, request.user)
        return Response(
            DaySerializer({"date": day, "results": slots}, context=self._context()).data
        )

    @extend_schema(
        summary="Terminer un appel : seulement les absents et les retardataires",
        description="Avec `Idempotency-Key`, un second envoi rend la première réponse.",
        parameters=[OpenApiParameter(HEADER, str, OpenApiParameter.HEADER)],
        request=RollCallWriteSerializer,
        responses={201: SheetSerializer, 409: CONFLICT},
    )
    def create(self, request):
        school, data = self.get_scoped_school(), self._validated(RollCallWriteSerializer)

        def operation():
            slot = self._slot_of(close_roll_call(school, data, request))
            return status.HTTP_201_CREATED, self._sheet(slot).data

        if HEADER in request.headers:
            # L'heure d'envoi du téléphone change à chaque essai
            key = get_idempotency_key(request)
            return run_idempotent(request, school, key, operation, ignored=("phone_time",))
        code, sheet = operation()
        return Response(sheet, status=code)

    @extend_schema(
        summary="Feuille d'appel d'un cours, fait ou non",
        parameters=[SheetQuerySerializer],
        responses=SheetSerializer,
    )
    def sheet(self, request):
        return self._sheet(self._slot(self._validated(SheetQuerySerializer, request.query_params)))

    @extend_schema(
        summary="Corriger un appel terminé, motif obligatoire",
        request=CorrectionWriteSerializer,
        responses={200: SheetSerializer, 409: CONFLICT},
    )
    def correct(self, request, pk=None):
        roll_call = self.get_object()
        correct_roll_call(roll_call, self._validated(CorrectionWriteSerializer), request)
        return self._sheet(self._slot_of(roll_call))


class AbsenceViewSet(AttendanceViewSet):
    queryset = Absence.objects.all()
    serializer_class = AbsenceSerializer
    pagination_class = StandardPagination
    feature_required_levels = {"list": AccessLevel.ADMIN}

    @extend_schema(
        summary="Absences et retards",
        parameters=[AbsenceQuerySerializer],
        responses=AbsenceSerializer(many=True),
    )
    def list(self, request):
        query = self._validated(AbsenceQuerySerializer, request.query_params)
        names = {
            "date": "roll_call__date",
            "classroom": "roll_call__classroom",
            "student": "student",
        }
        rows = self.get_queryset().filter(**{names[key]: value for key, value in query.items()})
        page = self.paginate_queryset(
            absence_rows(rows).order_by(
                "-roll_call__date", "roll_call__start_time", "student__last_name", "pk"
            )
        )
        return self.get_paginated_response(AbsenceSerializer(page, many=True).data)


class JustificationViewSet(JsonErrorsMixin, AttendanceViewSet):
    queryset = justification_rows()
    serializer_class = JustificationSerializer
    pagination_class = StandardPagination
    feature_required_levels = dict.fromkeys(
        ("list", "create", "decide", "proof"), AccessLevel.ADMIN
    )

    def _written(self, justification, code=status.HTTP_200_OK):
        fresh = justification_rows().get(pk=justification.pk)
        return Response(JustificationSerializer(fresh).data, status=code)

    @extend_schema(
        summary="Motifs d'absence, les plus récents d'abord",
        responses=JustificationSerializer(many=True),
    )
    def list(self, request):
        page = self.paginate_queryset(self.get_queryset().order_by("-created_at", "pk"))
        return self.get_paginated_response(JustificationSerializer(page, many=True).data)

    @extend_schema(
        summary="Justifier une absence",
        request={"multipart/form-data": JustificationWriteSerializer},
        responses={201: JustificationSerializer},
    )
    def create(self, request):
        data = self._validated(JustificationWriteSerializer)
        return self._written(justify(data.pop("student"), data, request), status.HTTP_201_CREATED)

    @extend_schema(
        summary="Accepter ou refuser un motif",
        request=DecisionSerializer,
        responses={200: JustificationSerializer, 409: CONFLICT},
    )
    def decide(self, request, pk=None):
        return self._written(
            decide(self.get_object(), self._validated(DecisionSerializer), request)
        )

    @extend_schema(summary="Photo du justificatif", responses=PROOF_RESPONSE)
    def proof(self, request, pk=None):
        proof = JustificationProof.objects.filter(justification=self.get_object()).first()
        if proof is None:
            raise NotFound("Aucune pièce jointe.")
        return image_response(proof.data, "image/jpeg")


PROOF_RENDERERS = [JSONRenderer, ImageRenderer]
