"""Suppression des données de démonstration."""

from apps.academics.models import (
    AcademicYear,
    Classroom,
    ClassroomTeacher,
    Enrollment,
    Guardian,
    Level,
    MatriculeCounter,
    Sequence,
    Student,
    StudentGuardian,
    StudentPhoto,
    Subject,
    Teacher,
)
from apps.accounts.models import SchoolAccess, User
from apps.attendance.models import Absence, Justification, RollCall, RollCallCorrection
from apps.badges.models import CardReading, PupilCard
from apps.checkins.models import CheckIn, CheckInCorrection, TeacherPhone
from apps.communications.models import (
    Notification,
    SchoolNotice,
    SupportMessage,
    SupportRequest,
)
from apps.consents.models import PhotoConsent
from apps.core.models import AuditLog
from apps.finance.models import (
    FeeConfig,
    FeeInstallment,
    Payment,
    Receipt,
    ReceiptCounter,
    SalaryCounter,
    SalaryPayment,
)
from apps.grades.models import (
    ClassroomSequence,
    Grade,
    GradeWorkflowEvent,
    HonorRoll,
    HonorRollRemoval,
    ReportCard,
    ReportCardLine,
)
from apps.payroll.models import Deduction, HourCorrection, SalaryLine, TeachingHour
from apps.platform.models import ActiveDay, UsageCounter
from apps.reports.models import DocumentTemplate, ExportJob
from apps.rollover.models import PupilDecision, VacantPost, YearPlan
from apps.scheduling.models import Period, Room, TimetableChange, TimetableEntry
from apps.tenants.models import School, SchoolImage, SchoolSettings

# Ordre imposé par les clés étrangères protégées : les dépendants d'abord.
_MODELS = {
    "usage_counters": UsageCounter,
    "active_days": ActiveDay,
    "photo_consents": PhotoConsent,
    "audit_logs": AuditLog,
    "export_jobs": ExportJob,
    "notifications": Notification,
    "support_messages": SupportMessage,
    "support_requests": SupportRequest,
    "school_notices": SchoolNotice,
    "honor_roll_removals": HonorRollRemoval,
    "honor_rolls": HonorRoll,
    "report_card_lines": ReportCardLine,
    "report_cards": ReportCard,
    "document_templates": DocumentTemplate,
    "grade_workflow_events": GradeWorkflowEvent,
    "grade_states": ClassroomSequence,
    "grades": Grade,
    "receipts": Receipt,
    "receipt_counters": ReceiptCounter,
    "payments": Payment,
    "salary_lines": SalaryLine,
    "hour_corrections": HourCorrection,
    "deductions": Deduction,
    "teaching_hours": TeachingHour,
    "salary_payments": SalaryPayment,
    "salary_counters": SalaryCounter,
    "pupil_decisions": PupilDecision,
    "vacant_posts": VacantPost,
    "year_plans": YearPlan,
    "justifications": Justification,  # et leurs pièces jointes
    "roll_call_corrections": RollCallCorrection,
    "card_readings": CardReading,
    "pupil_cards": PupilCard,
    "absences": Absence,
    "roll_calls": RollCall,
    "check_in_corrections": CheckInCorrection,
    "check_ins": CheckIn,
    "teacher_phones": TeacherPhone,
    "timetable_changes": TimetableChange,
    "timetable_entries": TimetableEntry,
    "rooms": Room,
    "periods": Period,
    "fee_installments": FeeInstallment,
    "fee_configs": FeeConfig,
    "student_guardians": StudentGuardian,
    "enrollments": Enrollment,
    "classroom_teachers": ClassroomTeacher,
    "subjects": Subject,
    "classrooms": Classroom,
    "sequences": Sequence,
    "student_photos": StudentPhoto,
    "matricule_counters": MatriculeCounter,
    "students": Student,
    "guardians": Guardian,
    "teachers": Teacher,
    "levels": Level,
    "academic_years": AcademicYear,
    "school_accesses": SchoolAccess,
    "users": User,
    "school_images": SchoolImage,
    "school_settings": SchoolSettings,
}


def delete_demo_data(prefix: str = "[DEMO]") -> dict:
    schools = School.objects.filter(name__startswith=prefix)
    school_ids = list(schools.values_list("pk", flat=True))
    if not school_ids:
        return {"schools": 0}
    counts = {
        label: model.objects.filter(school_id__in=school_ids).delete()[0]
        for label, model in _MODELS.items()
    }
    counts["schools"] = schools.delete()[0]
    return counts
