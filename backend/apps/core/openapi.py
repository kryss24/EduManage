"""Partie commune du schéma OpenAPI : erreurs et choix de l'école.

Les vues ne décrivent que leur réponse normale ; leurs erreurs viennent toutes de
`apps.core.exceptions` et ont donc partout la même forme.
"""

ERROR = {
    "type": "object",
    "description": "Refus. `code` identifie le motif quand le client peut agir.",
    "properties": {"detail": {"type": "string"}, "code": {"type": "string"}},
    "required": ["detail"],
    "additionalProperties": {},
}
VALIDATION_ERROR = {
    "type": "object",
    "description": (
        "Messages par champ, `non_field_errors` pour l'ensemble. Une liste ou un objet "
        "imbriqué suit la forme de la requête. `detail` seul si la requête est illisible."
    ),
    "additionalProperties": {},
    "example": {"first_name": ["Ce champ est obligatoire."]},
}
ERROR_BODY = {"$ref": "#/components/schemas/Error"}
SCHOOL_HEADER = {
    "name": "X-School-Id",
    "in": "header",
    "schema": {"type": "string", "format": "uuid"},
    "description": "École visée. Obligatoire pour un `SUPER_ADMIN`. Un `PARENT` ou un `TEACHER` "
    "choisit une de ses écoles (sinon la première). Ignoré pour les autres.",
}
# Absents pour certains rôles (salaire, effectif) : jamais garantis au client.
_PAY = {"monthly_salary", "contract_type", "hourly_rate"}
ROLE_DEPENDENT_FIELDS = {
    "TeacherWithSalary": _PAY,
    "TeacherDetailWithSalary": _PAY,
    "StaffFeeConfig": {"students_count", "expected_total"},
}
DESCRIPTIONS = {
    "400": "Requête invalide",
    "401": "Non connecté, ou session expirée",
    "403": "Rôle, offre ou école non autorisés",
    "404": "Introuvable, ou dans une autre école",
    "409": "Contraire à une règle métier, voir `code`",
    "415": "Format du corps non pris en charge",
    "429": "Trop de requêtes, voir l'en-tête `Retry-After`",
}
_ID = "3f2504e0-4f89-41d3-9a0c-0305e82c3301"
# Corps d'exemple des écritures les plus utilisées ; `login` a le sien dans sa vue.
EXAMPLES = {
    ("/api/payments/", "post"): {
        "student": _ID,
        "installment": _ID,
        "amount": 25000,
        "payment_method": "CASH",
    },
    ("/api/grades/grid/", "put"): {
        "subject": _ID,
        "sequence": _ID,
        "grades": [{"student": _ID, "value": "14.50"}, {"student": _ID, "value": None}],
    },
    ("/api/students/", "post"): {
        "first_name": "Grace",
        "last_name": "Mballa",
        "birth_date": "2018-04-12",
        "gender": "F",
        "classroom": _ID,
        "guardians": [
            {
                "first_name": "Paul",
                "last_name": "Mballa",
                "phone": "+237690000000",
                "relationship": "FATHER",
            }
        ],
    },
}
METHODS = ("get", "post", "put", "patch", "delete")
WRITES = ("post", "put", "patch", "delete")
PROBES = ("/api/health/", "/api/ready/")


def _is_public(operation: dict) -> bool:
    return not operation.get("security") or {} in operation["security"]


def _error_codes(path: str, method: str, operation: dict) -> set[str]:
    if path in PROBES:
        return set()
    codes = {"429"}
    has_input = bool(operation.get("parameters") or operation.get("requestBody"))
    if has_input:
        codes.add("400")
    if operation.get("requestBody"):
        codes.add("415")
    if not _is_public(operation):
        codes |= {"401", "403"}
        if has_input:
            codes.add("404")
        if method in WRITES:
            codes.add("409")
    return codes


def _targets_a_school(path: str, operation: dict) -> bool:
    without_school = ("/api/auth/", "/api/schools/", "/api/parent/", "/api/teacher/")
    return not _is_public(operation) and not path.startswith(without_school)


def _response(code: str) -> dict:
    name = "ValidationError" if code == "400" else "Error"
    schema = {"$ref": f"#/components/schemas/{name}"}
    return {
        "description": DESCRIPTIONS[code],
        "content": {"application/json": {"schema": schema}},
    }


def complete_schema(result, generator, request, public):
    """Étape finale de drf-spectacular (`POSTPROCESSING_HOOKS`)."""
    schemas = result["components"]["schemas"]
    for name, optional in ROLE_DEPENDENT_FIELDS.items():
        schemas[name]["required"] = [f for f in schemas[name]["required"] if f not in optional]
    schemas |= {"Error": ERROR, "ValidationError": VALIDATION_ERROR}
    result["components"]["parameters"] = {"SchoolId": SCHOOL_HEADER}
    for (path, method), example in EXAMPLES.items():
        content = result["paths"][path][method]["requestBody"]["content"]
        content["application/json"]["example"] = example
    for path, operations in result["paths"].items():
        for method in METHODS:
            if operation := operations.get(method):
                if _targets_a_school(path, operation):
                    reference = {"$ref": "#/components/parameters/SchoolId"}
                    operation.setdefault("parameters", []).append(reference)
                responses = operation["responses"]
                for code in sorted(_error_codes(path, method, operation)):
                    responses.setdefault(code, _response(code))
    return result
