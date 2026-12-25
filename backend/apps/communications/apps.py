from django.apps import AppConfig


class CommunicationsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.communications"
    verbose_name = "Espace parent & communication"

    def ready(self):
        from . import receivers  # noqa: F401  (abonnements aux signaux)
