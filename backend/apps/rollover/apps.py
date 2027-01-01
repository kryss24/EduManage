from django.apps import AppConfig


class RolloverConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.rollover"
    verbose_name = "Passage à l'année suivante"

    def ready(self):
        from . import receivers  # noqa: F401  (abonnements aux signaux)
