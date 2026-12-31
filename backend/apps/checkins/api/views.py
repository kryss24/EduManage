"""Pointage : l'enseignant scanne le QR de sa salle, la direction suit et corrige."""

from datetime import date, timedelta

from drf_spectacular.helpers import forced_singular_serializer
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.viewsets import GenericViewSet

from apps.academics.models import Teacher
from apps.accounts.features import AccessLevel
from apps.accounts.permissions import HasFeatureAccess
from apps.checkins.models import CheckInCorrection, TeacherPhone
from apps.checkins.phones import set_phone_cookie
from apps.checkins.shifts import WAITING, shifts_between
from apps.core.openapi import ERROR_BODY
from apps.core.tenancy import SchoolIsActive, TenantScopedViewSetMixin
from apps.scheduling.api.settings_services import usual_classrooms
from apps.scheduling.models import Room
from apps.scheduling.weeks import monday_of
from apps.tenants.plans import check_in_active
from apps.tenants.school_settings import get_school_settings

from .serializers import (
    ArrivalsQuerySerializer,
    ArrivalsSerializer,
    MineSerializer,
    MonthQuerySerializer,
    NoteSerializer,
    RoomCodeSerializer,
    RoomCodesSerializer,
    ScanSerializer,
    TeacherMonthSerializer,
)
from .services import (
    current_shift,
    local_now,
    note,
    own_profile,
    renew_code,
    roll_call_to_do,
    scan,
    unlink_phone,
)

CONFLICT = OpenApiResponse(ERROR_BODY, "Refus, voir `code`")
HISTORY = 10


class CheckInBase(TenantScopedViewSetMixin, GenericViewSet):
    permission_classes = [IsAuthenticated, SchoolIsActive, HasFeatureAccess]
    feature = "attendance"
    filter_backends = []
    pagination_class = None

    def _validated(self, serializer_class, data=None):
        serializer = serializer_class(
            data=self.request.data if data is None else data,
            context=self.get_serializer_context(),
        )
        serializer.is_valid(raise_exception=True)
        return dict(serializer.validated_data)

    def _load(self):
        """École, réglages et heure locale : la base de toutes les réponses."""
        self.school = self.get_scoped_school()
        self.rules = get_school_settings(self.school)
        self.now = local_now(self.school)
        self.active = check_in_active(self.school, self.rules)

    def _shifts(self, first: date, last: date, teacher=None):
        if not self.active:
            return []
        return shifts_between(self.school, self.rules, first, last, teacher)

    def _context(self) -> dict:
        late_after = self.rules.check_in_late_after
        return {**self.get_serializer_context(), "now": self.now, "late_after": late_after}


class CheckInViewSet(CheckInBase):
    queryset = Teacher.objects.all()
    serializer_class = MineSerializer
    feature_required_levels = {
        "mine": AccessLevel.WRITE,
        "create": AccessLevel.WRITE,
        **dict.fromkeys(("arrivals", "note", "month", "unlink"), AccessLevel.ADMIN),
    }

    def _mine(self, code=status.HTTP_200_OK):
        self._load()
        teacher = own_profile(self.school, self.request.user)
        today = self.now.date()
        week = self._shifts(monday_of(today), today, teacher)
        shift, opened = current_shift(
            [item for item in week if item.date == today], self.rules, self.now
        )
        seen = {"now": self.now, "late_after": self.rules.check_in_late_after}
        data = {
            "active": self.active,
            "open": opened,
            "next": shift,
            "lesson": shift and shift.lesson_at(self.now.time()),
            "roll_call": roll_call_to_do(self.school, shift, self.request.user) if opened else None,
            "week": [item for item in reversed(week) if item.state(**seen) != WAITING],
        }
        return Response(MineSerializer(data, context=self._context()).data, status=code)

    @extend_schema(summary="Mon pointage : l'arrivée à noter et ma semaine")
    def mine(self, request):
        return self._mine()

    @extend_schema(
        summary="Pointer en scannant le QR de la salle",
        request=ScanSerializer,
        responses={201: MineSerializer, 409: CONFLICT},
    )
    def create(self, request):
        code = self._validated(ScanSerializer)["code"]
        _shift, cookie = scan(self.get_scoped_school(), code, request)
        response = self._mine(status.HTTP_201_CREATED)
        set_phone_cookie(response, cookie)
        return response

    def _arrivals(self, day: date | None):
        self._load()
        day = day or self.now.date()
        corrections = CheckInCorrection.objects.filter(school=self.school)
        data = {
            "active": self.active,
            "date": day,
            "results": self._shifts(day, day),
            "corrections": corrections.select_related("check_in__teacher", "corrected_by")[
                :HISTORY
            ],
        }
        return Response(ArrivalsSerializer(data, context=self._context()).data)

    @extend_schema(
        summary="Arrivées des enseignants un jour donné",
        parameters=[ArrivalsQuerySerializer],
        responses=forced_singular_serializer(ArrivalsSerializer),
    )
    def arrivals(self, request):
        query = self._validated(ArrivalsQuerySerializer, request.query_params)
        return self._arrivals(query.get("date"))

    @extend_schema(
        summary="Noter ou corriger une arrivée, motif obligatoire",
        request=NoteSerializer,
        responses={200: ArrivalsSerializer, 409: CONFLICT},
    )
    def note(self, request):
        row = note(self.get_scoped_school(), self._validated(NoteSerializer), request)
        return self._arrivals(row.date)

    def _month(self, teacher: Teacher, month: str | None):
        self._load()
        first = date.fromisoformat(f"{month}-01") if month else self.now.date().replace(day=1)
        last = (first + timedelta(days=31)).replace(day=1) - timedelta(days=1)
        shifts = self._shifts(first, min(last, self.now.date()), teacher)
        context = self._context()
        late_after = context["late_after"]
        data = {
            "active": self.active,
            "month": f"{first:%Y-%m}",
            "phone": TeacherPhone.objects.filter(teacher=teacher).first(),
            "results": [s for s in reversed(shifts) if s.state(self.now, late_after) != WAITING],
        }
        return Response(TeacherMonthSerializer(data, context=context).data)

    @extend_schema(
        summary="Arrivées d'un enseignant dans le mois, et son téléphone",
        parameters=[MonthQuerySerializer],
        responses=TeacherMonthSerializer,
    )
    def month(self, request, pk=None):
        query = self._validated(MonthQuerySerializer, request.query_params)
        return self._month(self.get_object(), query.get("month"))

    @extend_schema(
        summary="Délier le téléphone : le prochain utilisé sera lié",
        request=None,
        responses={200: TeacherMonthSerializer, 409: CONFLICT},
    )
    def unlink(self, request, pk=None):
        teacher = self.get_object()
        unlink_phone(teacher, request)
        return self._month(teacher, None)


class RoomCodeViewSet(CheckInBase):
    """Réservé à la direction : qui lit un code peut imprimer le QR."""

    queryset = Room.objects.filter(is_active=True)
    serializer_class = RoomCodeSerializer
    feature_required_levels = {"list": AccessLevel.ADMIN, "renew": AccessLevel.ADMIN}

    def get_serializer_context(self):
        context = super().get_serializer_context()
        if getattr(self, "swagger_fake_view", False):
            return context
        return {**context, "usual": usual_classrooms(self.get_scoped_school())}

    @extend_schema(
        summary="QR des salles à imprimer",
        responses=forced_singular_serializer(RoomCodesSerializer),
    )
    def list(self, request):
        return Response({"results": self.get_serializer(self.get_queryset(), many=True).data})

    @extend_schema(
        summary="Renouveler le QR d'une salle : l'ancien ne marche plus",
        request=None,
        responses=RoomCodeSerializer,
    )
    def renew(self, request, pk=None):
        room = self.get_object()
        renew_code(room, request)
        return Response(self.get_serializer(room).data)
