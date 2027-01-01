"""Nom unique, dans le schéma OpenAPI, de chaque liste de choix.

Sans lui, la même liste présente sous deux champs aurait deux noms.
"""

ENUM_NAMES = {
    "ZoneKeyEnum": "apps.reports.zones.ZoneKey",
    "HonorPeriodEnum": "apps.grades.models.HonorPeriod",
    "MarkColumnEnum": "apps.reports.zones.MarkColumn",
    "TemplateSideEnum": "apps.reports.models.TemplatePage.Side",
    "DocumentKindEnum": "apps.reports.models.DocumentTemplate.Kind",
    "RoleEnum": "apps.accounts.models.User.Role",
    "SpaceEnum": "apps.accounts.models.SPACE_CHOICES",
    "WorkRoleEnum": "apps.accounts.models.WORK_ROLE_CHOICES",
    "LanguageSectionEnum": "apps.academics.models.LanguageSection",
    "WorkflowStatusEnum": "apps.grades.models.WorkflowStatus",
    "GradeProgressStatusEnum": "apps.dashboards.api.admin_queries.PROGRESS_STATUSES",
    "TuitionStatusEnum": "apps.finance.dues.TUITION_STATUSES",
    "PaymentStatusEnum": "apps.finance.models.Payment.Status",
    "ExportStatusEnum": "apps.reports.models.ExportStatus",
    "PaymentMethodEnum": "apps.tenants.models.PaymentMethod",
    "NoticeStatusEnum": "apps.communications.models.NoticeStatus",
    "SupportStatusEnum": "apps.communications.models.SupportRequest.Status",
    "ModuleEnum": "apps.platform.modules.Module",
    "LessonStatusEnum": "apps.scheduling.weeks.STATUSES",
    "HourStatusEnum": "apps.payroll.models.HourStatus",
    "HourCauseEnum": "apps.payroll.models.Cause",
    "SalaryLineKindEnum": "apps.payroll.models.LineKind",
    "FindingKindEnum": "apps.checks.models.FindingKind",
    "FindingSubjectEnum": "apps.checks.api.serializers.FindingSubject",
    "DoubtEnum": "apps.attendance.models.Doubt",
    "ArrivalEnum": "apps.checkins.models.Arrival",
    "ArrivalStateEnum": "apps.checkins.shifts.STATES",
    "RollCallModeEnum": "apps.tenants.presence_settings.RollCallMode",
    "MarkEnum": "apps.attendance.models.Mark",
    "AbsenceStateEnum": "apps.attendance.summary.STATES",
    "PassOutcomeEnum": "apps.rollover.models.Outcome",
    "JustificationStatusEnum": "apps.attendance.models.Justification.Status",
}
