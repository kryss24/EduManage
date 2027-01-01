"""Chargement des élèves avec leur classe, leurs tuteurs et leur photo."""

from django.db.models import Prefetch, Q

from apps.academics.models import Enrollment, StudentGuardian, StudentPhoto
from apps.academics.visibility import parent_enrollments
from apps.accounts.models import User
from apps.consents.photos import photo_refused


def with_student_details(queryset, user, year_id=None, with_teachers=False):
    """Précharge tout ce qu'affichent les serializers, en nombre fixe de requêtes.

    `current_enrollment` est l'inscription de `year_id`, à défaut celle de
    l'année active. Un parent ne voit que sa propre fiche parmi les tuteurs :
    les coordonnées de l'autre parent ne lui sont pas données.
    """
    year = Q(academic_year=year_id) if year_id else Q(academic_year__is_active=True)
    is_parent = user.role == User.Role.PARENT
    known = parent_enrollments() if is_parent else Enrollment.objects.all()
    enrollments = known.filter(year).select_related("classroom", "academic_year")
    if with_teachers:
        enrollments = enrollments.prefetch_related("classroom__classroom_teachers__teacher")

    guardians = StudentGuardian.objects.select_related("guardian").order_by("created_at")
    if is_parent:
        guardians = guardians.filter(guardian__user=user)

    # Un parent connaît sa propre réponse, jamais celle de l'autre.
    answered_by = {"user": user} if is_parent else {}
    return queryset.annotate(photo_refused=photo_refused(**answered_by)).prefetch_related(
        Prefetch("enrollments", queryset=enrollments, to_attr="shown_enrollments"),
        Prefetch("student_guardians", queryset=guardians, to_attr="visible_guardians"),
        # Jamais les octets de l'image : seule l'empreinte sert à l'adresse.
        Prefetch("stored_photo", queryset=StudentPhoto.objects.defer("data")),
    )
