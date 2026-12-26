import copy

import pytest
import yaml
from django.conf import settings
from django.core.management import call_command

from apps.core.contract_alignment import read_contracts, to_markdown

DOCS = settings.BASE_DIR.parent / "docs"
CONTRACT = """
### `GET /api/items/{item_id}/`
```json
{"id": 1, "owner": {"name": "A", "age": 3}, "lost": true} // un commentaire
```
### `GET /api/items/`
```json
{"count": 1, "results": [{"id": 1, "owner": {"...": "..."}, "price": 5}]}
```
`POST /api/items/{id}/open|close/`, `GET /api/items/*`
### Refus
```json
{"detail": "Non.", "code": "no"}
```
### Cassé
```json
{"id": }
```
### Sans rapport
```json
{"alpha": 1, "beta": 2}
```
"""
OWNER = {"properties": {"name": {}, "phone": {}}}
ITEM = {
    "properties": {
        "id": {},
        "price": {},
        "owner": {"allOf": [{"$ref": "#/components/schemas/Owner"}]},
    }
}
READ = {"get": {"responses": {"200": {"$ref": "#/components/schemas/Item"}}}}
DOCUMENT = {
    "paths": {
        "/api/items/": READ,
        "/api/items/{id}/": READ,
        "/api/items/{id}/open/": {"post": {"responses": {"204": {}}}},
    },
    "components": {"schemas": {"Item": ITEM, "Owner": OWNER}},
}


@pytest.fixture
def contract(tmp_path):
    (tmp_path / "items.md").write_text(CONTRACT, encoding="utf-8")
    for ignored in ("README.md", "items-ecarts.md", "rapport-alignement.md"):
        (tmp_path / ignored).write_text(CONTRACT, encoding="utf-8")
    [found] = read_contracts(tmp_path, copy.deepcopy(DOCUMENT))
    return found


def test_routes(contract):
    assert ("GET", "/api/items/{item_id}/") in contract.routes
    assert contract.unknown_routes == [("POST", "/api/items/{id}/close/")]


def test_fields_nested_objects_included(contract):
    detail, page, unrelated = contract.examples
    assert (detail.schema, detail.missing) == ("Item", ["lost", "owner.age"])
    assert detail.extra == ["owner.phone", "price"]
    assert (page.schema, page.missing, page.extra) == ("Item", [], [])  # abrégé par `...`
    assert unrelated.schema == ""
    assert contract.unreadable == ["Cassé"]
    assert contract.gaps == 2


def test_report(contract):
    report = to_markdown([contract])
    assert "| [`items`](items.md) | 4 | 3 | **2 écart(s)** |" in report
    assert "- **Route absente de l'API** : `POST /api/items/{id}/close/`" in report
    assert "`owner.age`" in report


def test_the_versioned_report_is_up_to_date(tmp_path):
    target = tmp_path / "rapport.md"
    call_command("compare_contracts", "--output", str(target))
    versioned = DOCS / "api-contracts" / "rapport-alignement.md"
    up_to_date = versioned.read_text(encoding="utf-8") == target.read_text(encoding="utf-8")
    assert up_to_date, "Lancer `python manage.py compare_contracts`, puis valider le rapport."


def test_no_unexplained_gap():
    """Un écart avec un contrat doit être corrigé, ou expliqué dans `<module>-ecarts.md`."""
    document = yaml.load((DOCS / "openapi.yaml").read_text("utf-8"), Loader=yaml.CSafeLoader)
    for contract in read_contracts(DOCS / "api-contracts", document):
        explained = DOCS / "api-contracts" / f"{contract.name}-ecarts.md"
        text = explained.read_text(encoding="utf-8") if explained.exists() else ""
        fields = [name for example in contract.examples for name in example.missing]
        gaps = [url for _, url in contract.unknown_routes] + fields
        assert [gap for gap in gaps if gap not in text] == [], contract.name
