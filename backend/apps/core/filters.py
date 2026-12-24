"""Filtres et tris partagés par tous les modules d'API."""

from rest_framework import filters
from rest_framework.exceptions import ValidationError


class StrictOrderingFilter(filters.OrderingFilter):
    """OrderingFilter avec validation stricte contre une liste blanche.

    Refuse (400) tout paramètre de tri qui ne figure pas explicitement
    dans `ordering_fields` de la vue, empêchant les fuites ou injections SQL.
    """

    def get_ordering(self, request, queryset, view):
        params = request.query_params.get(self.ordering_param)
        if params:
            fields = [param.strip() for param in params.split(",") if param.strip()]
            valid_fields = getattr(view, "ordering_fields", [])
            for field in fields:
                stripped = field.lstrip("-+")
                if stripped not in valid_fields:
                    raise ValidationError(
                        {"ordering": f"Le champ de tri '{field}' n'est pas autorisé."}
                    )
        return super().get_ordering(request, queryset, view)
