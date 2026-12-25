"""Stockage des photos : un seul point à changer pour un stockage objet."""

from typing import Protocol

from apps.academics.models import Student, StudentPhoto

from .photo_processing import ProcessedPhoto


class PhotoStorage(Protocol):
    def save(self, student: Student, photo: ProcessedPhoto) -> None: ...

    def load(self, student: Student) -> ProcessedPhoto | None: ...

    def delete(self, student: Student) -> bool:
        """`True` si une photo existait."""
        ...


class DatabasePhotoStorage:
    """Photos dans PostgreSQL (quelques dizaines de Ko chacune)."""

    def save(self, student, photo):
        StudentPhoto.objects.update_or_create(
            student=student,
            defaults={
                "school": student.school,
                "data": photo.data,
                "content_type": photo.content_type,
                "byte_size": len(photo.data),
                "sha256": photo.sha256,
            },
        )

    def load(self, student):
        stored = StudentPhoto.objects.filter(student=student).first()
        if stored is None:
            return None
        return ProcessedPhoto(bytes(stored.data), stored.content_type, stored.sha256)

    def delete(self, student):
        return StudentPhoto.objects.filter(student=student).delete()[0] > 0


photo_storage: PhotoStorage = DatabasePhotoStorage()
