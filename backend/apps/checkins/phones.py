"""Un seul téléphone par enseignant, reconnu à un cookie que lui seul possède."""

import hashlib
import secrets

from django.conf import settings

from apps.academics.models import Teacher
from apps.core.exceptions import BusinessError

from .models import TeacherPhone

COOKIE_NAME = "edumanage_phone"
COOKIE_PATH = "/api/check-ins/"
COOKIE_DAYS = 400  # le maximum accepté par les navigateurs ; relancé à chaque pointage
_NAMES = [("Android", "Téléphone Android"), ("iPhone", "iPhone"), ("iPad", "iPad")]


def _fingerprint(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def _device_name(user_agent: str) -> str:
    return next((name for sign, name in _NAMES if sign in user_agent), "Ordinateur")


def use_phone(teacher: Teacher, request) -> str:
    """Vérifie le téléphone, ou lie celui-ci. Rend la valeur à garder dans le cookie."""
    value = request.COOKIES.get(COOKIE_NAME, "")
    link = TeacherPhone.objects.filter(teacher=teacher).first()
    if link:
        if value and secrets.compare_digest(link.fingerprint, _fingerprint(value)):
            return value
        raise BusinessError(
            "Vous pointez avec un autre téléphone. S'il a changé, demandez à la direction "
            "de délier l'ancien.",
            code="phone_not_linked",
        )
    value = value or secrets.token_urlsafe(32)
    fingerprint = _fingerprint(value)
    if TeacherPhone.objects.filter(school=teacher.school, fingerprint=fingerprint).exists():
        raise BusinessError(
            "Ce téléphone sert déjà au pointage d'un autre enseignant.", code="phone_already_used"
        )
    TeacherPhone.objects.create(
        school=teacher.school,
        teacher=teacher,
        fingerprint=fingerprint,
        name=_device_name(request.headers.get("User-Agent", "")),
    )
    return value


def set_phone_cookie(response, value: str) -> None:
    response.set_cookie(
        COOKIE_NAME,
        value,
        max_age=COOKIE_DAYS * 24 * 60 * 60,
        httponly=True,
        secure=settings.AUTH_COOKIE_SECURE,
        samesite=settings.AUTH_COOKIE_SAMESITE,
        path=COOKIE_PATH,
        domain=settings.AUTH_COOKIE_DOMAIN,
    )
