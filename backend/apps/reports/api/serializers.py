"""Serializers des documents et des exports."""

from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.reports.exports import export_filename
from apps.reports.models import ExportJob, ExportStatus


class ReportCardQuerySerializer(serializers.Serializer):
    sequence = serializers.UUIDField()
    preview = serializers.BooleanField(
        default=False, help_text="Accepte un aperçu, marqué « APERÇU », si rien n'est publié."
    )


class ExportRequestSerializer(serializers.Serializer):
    sequence = serializers.UUIDField()


class ExportJobSerializer(serializers.ModelSerializer):
    job_id = serializers.UUIDField(source="id")
    classroom_name = serializers.CharField(source="classroom.name")
    sequence_number = serializers.IntegerField(source="sequence.number")
    progress = serializers.SerializerMethodField(help_text="Pourcentage, 100 une fois terminé.")
    filename = serializers.SerializerMethodField()
    download_url = serializers.SerializerMethodField()
    error = serializers.SerializerMethodField()

    class Meta:
        model = ExportJob
        fields = [
            "job_id",
            "classroom",
            "classroom_name",
            "sequence",
            "sequence_number",
            "status",
            "progress",
            "total_students",
            "processed_students",
            "filename",
            "download_url",
            "error",
            "expires_at",
        ]
        read_only_fields = fields

    @extend_schema_field(serializers.IntegerField(min_value=0, max_value=100))
    def get_progress(self, job):
        if job.status == ExportStatus.COMPLETED:
            return 100
        # 99 au plus : l'archive n'est pas encore enregistrée.
        return min(99, 100 * job.processed_students // max(job.total_students, 1))

    def get_filename(self, job) -> str | None:
        return export_filename(job) if job.status == ExportStatus.COMPLETED else None

    def get_download_url(self, job) -> str | None:
        if job.status != ExportStatus.COMPLETED:
            return None
        return f"/api/documents/exports/{job.id}/download/"

    def get_error(self, job) -> str | None:
        if job.status != ExportStatus.FAILED:
            return None
        return "L'export a échoué. Relancez-le ; si l'échec se répète, prévenez l'assistance."
