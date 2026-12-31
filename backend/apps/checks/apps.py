from django.apps import AppConfig


class ChecksConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.checks"
    verbose_name = "Contrôles automatiques"

    def ready(self):
        from . import receivers  # noqa: F401  (abonnements aux signaux)
