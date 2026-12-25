"""Socle commun aux serializers du module."""

from rest_framework import serializers

from apps.core.tenancy import TenantModelSerializer, get_request_school


class SchoolAwareSerializer(TenantModelSerializer):
    """Serializer dont les validations ont besoin de l'école concernée."""

    def _get_school(self):
        request = self.context.get("request")
        if request:
            return get_request_school(request)
        if self.instance:
            return self.instance.school
        raise serializers.ValidationError("Impossible de déterminer l'école de la requête.")


class SentenceListSerializer(serializers.ListSerializer):
    """Liste dont les erreurs sont des phrases (« Ligne 2 (nom) : … »), et non
    des objets que l'interface ne saurait pas afficher."""

    item_label = "Ligne"

    def run_validation(self, data=serializers.empty):
        try:
            return super().run_validation(data)
        except serializers.ValidationError as exc:
            raise serializers.ValidationError(self._as_sentences(exc.detail)) from exc

    def _as_sentences(self, detail) -> list[str]:
        """Selon le cas, DRF renvoie une liste, ou un dictionnaire par position."""
        entries = detail.items() if isinstance(detail, dict) else enumerate(detail)
        sentences = []
        for position, errors in entries:
            if isinstance(errors, dict):
                sentences += self._item_sentences(int(position) + 1, errors)
            else:  # la liste elle-même est refusée (vide, mauvais type)
                sentences += [str(e) for e in (errors if isinstance(errors, list) else [errors])]
        return sentences

    def _item_sentences(self, number, errors) -> list[str]:
        sentences = []
        for field, messages in errors.items():
            known = self.child.fields.get(field)
            label = f" ({known.label})" if known is not None else ""
            sentences += [f"{self.item_label} {number}{label} : {m}" for m in messages]
        return sentences
