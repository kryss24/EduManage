import datetime

import factory

from apps.finance.models import FeeConfig, FeeInstallment

from .academics import ClassroomFactory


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
