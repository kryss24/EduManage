"""État partagé par les étapes de création d'une école de démonstration."""

import random
from collections import Counter
from dataclasses import dataclass

from apps.accounts.models import User
from apps.tenants.models import School


@dataclass
class DemoContext:
    school: School
    config: dict
    password: str
    rng: random.Random
    summary: Counter

    def get_or_create(self, model, label, defaults, /, **lookup):
        """`get_or_create` qui rattache à l'école et compte les créations."""
        instance, created = model.objects.get_or_create(
            **lookup, defaults={"school": self.school, **defaults}
        )
        self.summary[label] += int(created)
        return instance

    def user(self, local_part, role, first_name, last_name, is_active=True):
        user, created = User.objects.get_or_create(
            email=f"{local_part}@{self.config['domain']}",
            defaults={
                "first_name": first_name,
                "last_name": last_name,
                "role": role,
                "school": self.school,
                "is_active": is_active,
            },
        )
        if created:
            user.set_password(self.password)
            user.save(update_fields=["password"])
        self.summary["users"] += int(created)
        return user
