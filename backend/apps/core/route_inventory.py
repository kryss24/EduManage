"""Inventaire des routes de l'API et de leurs droits, lu dans le code lui-même.

Les rôles autorisés ne sont pas déduits de la matrice : les permissions de
chaque vue sont réellement interrogées, pour chaque rôle.
"""

from __future__ import annotations

import re
from collections.abc import Iterator
from dataclasses import dataclass, field
from types import SimpleNamespace

from django.contrib.auth.models import AnonymousUser
from django.urls import get_resolver

from apps.accounts.features import AccessLevel
from apps.accounts.models import User
from apps.accounts.permissions import HasFeatureAccess
from apps.tenants.models import School

METHODS = ("get", "post", "put", "patch", "delete")

# Accessibles sans jeton : tout ajout ici est une décision de sécurité.
PUBLIC_ROUTES = {
    "/api/health/": "Sonde de vie",
    "/api/ready/": "Sonde d'exploitation, sans détail interne",
    "/api/auth/login/": "Connexion",
    "/api/auth/refresh/": "Renouvellement par le cookie, origine vérifiée",
    "/api/auth/password-reset/": "Demande de lien, réponse toujours identique",
    "/api/auth/password-reset/confirm/": "Lien à usage unique",
    "/api/auth/invitation/accept/": "Lien à usage unique",
    "/api/publisher/": "Éditeur du site : mention légale publique",
}

# Protégées sans passer par la matrice, avec la raison.
OTHER_ROUTES = {
    "/api/auth/logout/": "Son propre compte",
    "/api/auth/me/": "Son propre compte",
    "/api/auth/change-password/": "Son propre compte",
    "/api/school-settings/": "Lecture ouverte à tous les comptes de l'école",
    "/api/dashboards/admin/": "Réservée à la direction",
    "/api/dashboards/activities/": "Réservée à la direction",
    "/api/dashboards/teacher/": "Réservée aux enseignants",
    "/api/timetable/mine/": "Ses propres cours",
    "/api/teachers/me/hours/": "Ses propres heures",
    "/api/teachers/me/salaries/": "Ses propres versements",
    "/api/teachers/me/salaries/{pk}/receipt.pdf": "Ses propres versements",
    "/api/teacher/schools/": "Ses propres écoles",
    "/api/teacher/school-requests/{pk}/accept/": "Demandes adressées à ce compte",
    "/api/teacher/school-requests/{pk}/refuse/": "Demandes adressées à ce compte",
    "/api/parent/school-requests/{pk}/accept/": "Demandes adressées à ce compte",
    "/api/parent/school-requests/{pk}/refuse/": "Demandes adressées à ce compte",
    "/api/post-requests/{pk}/accept/": "Demandes adressées à ce compte",
    "/api/post-requests/{pk}/refuse/": "Demandes adressées à ce compte",
    "/api/spaces/": "Ses propres rôles et postes",
    "/api/parent/": "Réservées aux parents, pour leurs enfants",
}


@dataclass
class Access:
    path: str
    method: str
    feature: str | None = None
    level: str | None = None
    roles: list[str] = field(default_factory=list)
    public: bool = False

    @property
    def reason(self) -> str:
        """Pourquoi la route échappe à la matrice ; vide si rien ne l'explique."""
        if self.public:
            return PUBLIC_ROUTES.get(self.path, "")
        if self.path in OTHER_ROUTES:
            return OTHER_ROUTES[self.path]
        return OTHER_ROUTES["/api/parent/"] if self.path.startswith("/api/parent/") else ""


def _readable(path: str) -> str:
    path = re.sub(r"\(\?P<(\w+)>[^)]*\)", r"{\1}", path)
    path = re.sub(r"<(?:\w+:)?(\w+)>", r"{\1}", path)
    return "/" + path.replace("^", "").replace("$", "")


def _callbacks(resolver, prefix="") -> Iterator:
    for pattern in resolver.url_patterns:
        path = prefix + str(pattern.pattern)
        if hasattr(pattern, "url_patterns"):
            yield from _callbacks(pattern, path)
        elif path.startswith("api/") and "(?P<format>" not in path:
            yield _readable(path), pattern.callback


def _handlers(callback) -> dict:
    """`{méthode: action}` ; l'action n'existe que pour un ViewSet."""
    actions = getattr(callback, "actions", None)
    offered = [method for method in METHODS if method in callback.cls.http_method_names]
    if actions:
        return {method: actions[method] for method in offered if method in actions}
    return {method: None for method in offered if hasattr(callback.cls, method)}


def _user(role):
    # Offre la plus complète : l'inventaire décrit les droits, pas les abonnements.
    school = School(name="Inventaire", plan=School.Plan.PREMIUM)
    user = User(role=role, school=school)
    user._schools_by_space = {role: [school]}  # comme lues en base : l'inventaire n'y accède pas
    return user


def _describe(path, callback, method, action) -> Access:
    view = callback.cls(**getattr(callback, "initkwargs", {}))
    view.action, view.kwargs = action, {}
    permissions = view.get_permissions()

    def allows(user):
        request = SimpleNamespace(user=user, method=method.upper(), headers={})
        return all(permission.has_permission(request, view) for permission in permissions)

    access = Access(path, method.upper(), public=allows(AnonymousUser()))
    if access.public:
        return access
    access.roles = [role.value for role in User.Role if allows(_user(role))]
    if any(isinstance(permission, HasFeatureAccess) for permission in permissions):
        access.feature = getattr(view, "feature", None)
        request = SimpleNamespace(method=access.method)
        access.level = str(HasFeatureAccess._required_level(request, view))
    return access


def api_routes(urlconf=None) -> list[Access]:
    routes = [
        _describe(path, callback, method, action)
        for path, callback in _callbacks(get_resolver(urlconf))
        if hasattr(callback, "cls") and not path.startswith("/api/schema/")
        for method, action in _handlers(callback).items()
    ]
    return sorted(routes, key=lambda route: (route.path, METHODS.index(route.method.lower())))


def plain_views(urlconf=None) -> list[str]:
    """Routes `/api/` hors DRF : les permissions ne s'y appliqueraient pas."""
    return [path for path, view in _callbacks(get_resolver(urlconf)) if not hasattr(view, "cls")]


def to_markdown(routes: list[Access]) -> str:
    lines = [
        "# Inventaire des routes de l'API",
        "",
        "> Fichier généré : ne pas le modifier. Le recréer avec "
        "`python manage.py export_routes` ; un test échoue s'il n'est plus à jour.",
        "",
        "- **Niveau** : `L` lecture, `E` écriture, `A` administration (matrice de "
        "[`securite.md`](securite.md#2-matrice-de-permissions)).",
        "- **Rôles** : obtenus en interrogeant les permissions de chaque vue. Un service peut "
        "refuser davantage : matière d'un collègue, enfant d'un autre parent, autre école.",
        "- Le logo (`/api/school-settings/images/logo/`) est lisible par tous les comptes de "
        "l'école ; le cachet et la signature, par la direction seulement.",
        "- `SUPER_ADMIN` doit désigner l'école par l'en-tête `X-School-Id`.",
        "- `/api/schema/` n'existe qu'en développement (`DEBUG=True`).",
        "",
        "| Route | Méthode | Fonctionnalité | Niveau | Rôles autorisés |",
        "|---|---|---|---|---|",
    ]
    everyone = len(User.Role)
    for route in routes:
        feature = f"`{route.feature}`" if route.feature else f"— ({route.reason})"
        roles = "Tous les comptes" if len(route.roles) == everyone else ", ".join(route.roles)
        level = AccessLevel(route.level).value if route.level else "—"
        lines.append(
            f"| `{route.path}` | {route.method} | {feature} | {level} "
            f"| {'**Public**' if route.public else roles} |"
        )
    return "\n".join(lines) + "\n"
