"""Ce que toute réponse doit respecter, quelle que soit la requête."""

import re

from schemathesis import checks

TECHNICAL = re.compile(
    r"Traceback|psycopg|django\.|rest_framework|site-packages|/app/|\bSELECT \"|IntegrityError|"
    r"DoesNotExist|violates|constraint"
)
UUID = re.compile(r"[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}")

checks.load_all_checks()
STANDARD = [
    checks.not_a_server_error,
    checks.CHECKS.get_one("status_code_conformance"),
    checks.CHECKS.get_one("content_type_conformance"),
    checks.CHECKS.get_one("response_schema_conformance"),
]


def sent_text(case) -> str:
    return repr((case.path_parameters, case.query, case.body))


def assert_no_technical_detail(case, response):
    if response.status_code >= 400 and (found := TECHNICAL.search(response.text_lossy())):
        raise AssertionError(f"détail technique « {found[0]} » dans {response.text_lossy()[:300]}")


def assert_no_foreign_id(case, response, foreign_ids):
    """Un identifiant reçu dans la requête peut revenir dans un message d'erreur."""
    leaked = foreign_ids.intersection(UUID.findall(response.text_lossy()))
    leaked = {pk for pk in leaked if pk not in sent_text(case)}
    if leaked:
        raise AssertionError(f"identifiants d'une autre école : {sorted(leaked)[:3]}")
