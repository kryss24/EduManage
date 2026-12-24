"""Travaux hors requête : fil séparé, erreurs isolées."""

import threading

import pytest

from apps.core import background
from apps.tenants.models import School
from tests.factories import SchoolFactory


@pytest.mark.django_db(transaction=True)
def test_runs_in_another_thread_with_its_own_connection(settings):
    settings.BACKGROUND_TASKS_EAGER = False
    SchoolFactory()
    done = threading.Event()
    seen = {}

    def job(label):
        seen.update(label=label, thread=threading.current_thread().name, n=School.objects.count())
        done.set()

    background.run_in_background(job, "ok")
    assert done.wait(10)
    assert seen["label"] == "ok"
    assert seen["n"] == 1
    assert seen["thread"].startswith("background")
    # Le fil a fini de fermer sa connexion avant la suppression de la base de test.
    background._executor.submit(lambda: None).result(10)


def test_failure_does_not_reach_the_caller(security_caplog):
    def job():
        raise ValueError("secret")

    background.run_in_background(job)
    assert "background_task_failed" in security_caplog.text
    assert "secret" not in security_caplog.text
