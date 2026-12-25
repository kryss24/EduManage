import datetime

import factory
from django.utils import timezone

from apps.finance.api.payment_services import create_payment
from apps.finance.api.salary_services import create_salary
from apps.finance.models import FeeConfig, FeeInstallment, Payment, SalaryPayment

from .academics import ClassroomFactory, EnrollmentFactory, TeacherFactory
from .accounts import UserFactory


class FeeConfigFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = FeeConfig

    school = factory.SelfAttribute("classroom.school")
    classroom = factory.SubFactory(ClassroomFactory)
    total_amount = 150_000


class FeeInstallmentFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = FeeInstallment

    school = factory.SelfAttribute("fee_config.school")
    fee_config = factory.SubFactory(FeeConfigFactory)
    order = 1
    label = "Inscription"
    amount = 150_000
    due_date = factory.LazyAttribute(
        lambda o: o.fee_config.classroom.academic_year.start_date + datetime.timedelta(days=14)
    )


class PaymentFactory(factory.django.DjangoModelFactory):
    """Paiement avec son reçu. `cancelled=True` pour un paiement annulé."""

    class Meta:
        model = Payment

    class Params:
        cancelled = factory.Trait(
            status=Payment.Status.CANCELLED,
            cancelled_at=factory.LazyFunction(lambda: timezone.now()),
            cancelled_by=factory.SelfAttribute("cashier"),
            cancel_reason="Erreur de saisie",
        )

    school = factory.SelfAttribute("installment.school")
    installment = factory.SubFactory(FeeInstallmentFactory)
    student = factory.LazyAttribute(
        lambda o: EnrollmentFactory(classroom=o.installment.fee_config.classroom).student
    )
    amount = 10_000
    payment_method = "CASH"
    paid_at = factory.LazyFunction(lambda: timezone.now())
    cashier = factory.LazyAttribute(lambda o: UserFactory(school=o.school, role="CASHIER"))

    @classmethod
    def _create(cls, model_class, *args, **kwargs):
        return create_payment(**kwargs)


class SalaryPaymentFactory(factory.django.DjangoModelFactory):
    """Salaire versé. `cancelled=True` pour un versement annulé."""

    class Meta:
        model = SalaryPayment

    class Params:
        cancelled = factory.Trait(
            status=Payment.Status.CANCELLED,
            cancelled_at=factory.LazyFunction(lambda: timezone.now()),
            cancelled_by=factory.SelfAttribute("paid_by"),
            cancel_reason="Erreur de saisie",
        )

    school = factory.SelfAttribute("teacher.school")
    teacher = factory.SubFactory(TeacherFactory)
    month = datetime.date(2026, 12, 1)
    amount = 150_000
    payment_method = "BANK_TRANSFER"
    paid_at = factory.LazyFunction(lambda: timezone.now())
    paid_by = factory.LazyAttribute(lambda o: UserFactory(school=o.school, role="CASHIER"))

    @classmethod
    def _create(cls, model_class, *args, **kwargs):
        return create_salary(**kwargs)
