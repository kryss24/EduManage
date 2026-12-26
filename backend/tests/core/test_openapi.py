"""Le schéma OpenAPI : sans avertissement, complet et à jour dans `docs/openapi.yaml`."""

import pytest
import yaml
from django.conf import settings
from django.core.management import call_command

from apps.core.openapi import EXAMPLES
from apps.core.route_inventory import api_routes

SCHEMA_FILE = settings.BASE_DIR.parent / "docs" / "openapi.yaml"
METHODS = {"get", "post", "put", "patch", "delete"}


@pytest.fixture(scope="module")
def generated(tmp_path_factory):
    """`--fail-on-warn` : une vue mal décrite échoue ici."""
    target = tmp_path_factory.mktemp("openapi") / "openapi.yaml"
    call_command("spectacular", "--validate", "--fail-on-warn", "--file", str(target))
    return target.read_text(encoding="utf-8")


@pytest.fixture(scope="module")
def operations(generated):
    paths = yaml.load(generated, Loader=yaml.CSafeLoader)["paths"]
    return {(m, path): paths[path][m] for path in paths for m in METHODS & paths[path].keys()}


def test_the_versioned_schema_is_up_to_date(generated):
    message = (
        "L'API a changé. Lancer `python manage.py spectacular --file ../docs/openapi.yaml`, "
        "relire la différence (le frontend en dépend), puis la valider."
    )
    # Pas de `==` dans l'assertion : pytest afficherait 17 000 lignes.
    up_to_date = SCHEMA_FILE.read_text(encoding="utf-8") == generated
    assert up_to_date, message


def test_every_route_is_documented(operations):
    routes = {(r.method.lower(), r.path.replace("{pk}", "{id}")) for r in api_routes()}
    assert set(operations) == routes


def test_operation_ids_are_unique_and_stable(operations):
    names = [operation["operationId"] for operation in operations.values()]
    assert len(names) == len(set(names))
    # Un suffixe `_2` dépend de l'ordre des routes : le nom changerait tout seul.
    assert not [name for name in names if name.rsplit("_", 1)[-1].isdigit()]


def test_errors_are_documented(operations):
    create, public = operations["post", "/api/students/"], operations["post", "/api/auth/login/"]
    assert {"201", "400", "401", "403", "404", "409"} <= create["responses"].keys()
    assert "403" not in public["responses"]
    assert operations["get", "/api/health/"]["responses"].keys() == {"200"}


def test_examples_use_real_fields(generated):
    document = yaml.load(generated, Loader=yaml.CSafeLoader)
    schemas = document["components"]["schemas"]
    for (path, method), example in EXAMPLES.items():
        content = document["paths"][path][method]["requestBody"]["content"]["application/json"]
        schema = schemas[content["schema"]["$ref"].rsplit("/", 1)[1]]
        assert set(schema["required"]) <= example.keys() <= schema["properties"].keys(), path


@pytest.mark.django_db
def test_unknown_address_is_json(client):
    response = client.get("/api/inconnu/")
    assert (response.status_code, response.json()) == (404, {"detail": "Introuvable."})
