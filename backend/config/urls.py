from django.conf import settings
from django.urls import include, path

handler404 = "apps.core.views.not_found"
handler500 = "apps.core.views.server_error"

urlpatterns = [
    path("api/", include("apps.core.urls")),
    path("api/auth/", include("apps.accounts.urls")),
    path("api/", include("apps.tenants.api.urls")),
    path("api/", include("apps.accounts.api.urls")),
    path("api/", include("apps.academics.api.people_urls")),
    path("api/", include("apps.grades.api.urls")),
    path("api/timetable/", include("apps.scheduling.api.urls")),
    path("api/attendance/", include("apps.attendance.api.urls")),
    path("api/badges/", include("apps.badges.api.urls")),
    path("api/check-ins/", include("apps.checkins.api.urls")),
    path("api/", include("apps.reports.api.urls")),
    path("api/", include("apps.communications.api.urls")),
    path("api/parent/alerts/", include("apps.alerts.api.urls")),
    path("api/checks/", include("apps.checks.api.urls")),
    path("api/", include("apps.consents.api.urls")),
    path("api/", include("apps.platform.api.urls")),
    path("api/", include("apps.finance.api.salary_urls")),
    path("api/", include("apps.payroll.api.urls")),
    path("api/", include("apps.rollover.api.urls")),
    path("api/reports/", include("apps.finance.api.report_urls")),
    path("api/payments/", include("apps.finance.api.payment_urls")),
    path("api/dashboards/", include("apps.dashboards.api.urls")),
    path("api/fees/", include("apps.finance.api.urls")),
    path("api/academics/", include("apps.academics.api.urls")),
]

if settings.ADMIN_ENABLED:
    from django.contrib import admin

    urlpatterns.append(path("admin/", admin.site.urls))

if settings.DEBUG:
    from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

    urlpatterns += [
        path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
        path(
            "api/schema/docs/",
            SpectacularSwaggerView.as_view(url_name="schema"),
            name="schema-docs",
        ),
    ]
