"""Une base peuplée une fois, chaque requête annulée après coup."""

import pytest
import schemathesis
from django.core.wsgi import get_wsgi_application
from django.db import transaction
from drf_spectacular.generators import SchemaGenerator

from tests.contract.feeding import RequestFeeder
from tests.contract.world import create_world


@pytest.fixture(scope="module")
def world(django_db_setup, django_db_blocker):
    with django_db_blocker.unblock(), transaction.atomic():
        yield create_world()
        transaction.set_rollback(True)


@pytest.fixture(scope="session")
def openapi_document():
    return SchemaGenerator().get_schema(request=None, public=True)


@pytest.fixture(scope="module")
def api(world, openapi_document):
    schema = schemathesis.openapi.from_dict(RequestFeeder(openapi_document, world).result())
    schema.app = get_wsgi_application()
    return schema
