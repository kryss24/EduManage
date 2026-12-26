"""Compare les contrats `docs/api-contracts/*.md` au schéma `docs/openapi.yaml`.

Les contrats sont du texte : on y lit les routes (`GET /api/…`) et les exemples
JSON. Chaque exemple est rapproché du schéma qui lui ressemble le plus.
"""

import json
import re
from dataclasses import dataclass, field
from pathlib import Path

ROUTE = re.compile(r"\b(GET|POST|PUT|PATCH|DELETE)\b[` |*]*(/api/[^\s`)?,;»]*)")
SECTION = re.compile(r"^#{2,4} +(.+)$", re.M)
EXAMPLE = re.compile(r"```json\n(.*?)```", re.S)
# En dessous, l'exemple ne ressemble à rien de connu.
LIKENESS = 0.4
ELLIPSIS = "..."


@dataclass
class Example:
    title: str
    schema: str = ""
    missing: list[str] = field(default_factory=list)
    extra: list[str] = field(default_factory=list)


@dataclass
class Contract:
    name: str
    routes: list[tuple[str, str]] = field(default_factory=list)
    unknown_routes: list[tuple[str, str]] = field(default_factory=list)
    examples: list[Example] = field(default_factory=list)
    unreadable: list[str] = field(default_factory=list)

    @property
    def gaps(self) -> int:
        return len(self.unknown_routes) + sum(bool(e.missing) for e in self.examples)


def _shape(path: str) -> str:
    """`/api/payments/{id}/` et `/api/payments/{payment_id}` : la même route."""
    return re.sub(r"\{[^}]*\}|:\w+", "{}", path).rstrip("/.")


def _alternatives(path: str) -> list[str]:
    """`/x/{id}/activate|deactivate/` décrit deux routes."""
    grouped = next((part for part in path.split("/") if "|" in part), None)
    return [path.replace(grouped, name) for name in grouped.split("|")] if grouped else [path]


class Schemas:
    """Accès aux objets du document OpenAPI, références résolues."""

    def __init__(self, document: dict):
        self.components = document["components"]["schemas"]
        # Route → schémas de sa requête et de ses réponses normales.
        self.routes = {
            (method.upper(), _shape(path)): self._used_by(operation)
            for path, operations in document["paths"].items()
            for method, operation in operations.items()
        }

    @staticmethod
    def _used_by(operation: dict) -> set[str]:
        normal = [body for code, body in operation["responses"].items() if code < "300"]
        text = json.dumps([operation.get("requestBody"), normal])
        return set(re.findall(r"#/components/schemas/(\w+)", text))

    def resolve(self, schema: dict) -> dict:
        while True:
            if "$ref" in schema:
                schema = self.components[schema["$ref"].rsplit("/", 1)[1]]
            elif len(schema.get("allOf", [])) == 1:
                schema = schema["allOf"][0]
            else:
                return schema

    def closest(self, example: dict, title: str) -> str | None:
        """Le schéma aux champs les plus proches, objets imbriqués compris ; d'abord
        parmi ceux de la route que cite le titre."""

        def likeness(name):
            known = self.components[name].get("properties", {}).keys()
            return len(known & example.keys()) / len(known | example.keys()) if known else 0

        def distance(name):
            missing, extra = self.compare(example, self.components[name])
            return 3 * len(missing) + len(extra), name.startswith("Patched"), name

        cited = [self.routes.get((m, _shape(url)), set()) for m, url in ROUTE.findall(title)]
        for candidates in (set().union(*cited), self.components):
            close = [name for name in candidates if likeness(name) >= LIKENESS]
            if close:
                return min(close, key=distance)
        return None

    def compare(self, value, schema: dict, path: str = "") -> tuple[list[str], list[str]]:
        """(champs du contrat absents de l'API, champs de l'API absents du contrat)."""
        schema = self.resolve(schema)
        if isinstance(value, list):
            return (
                self.compare(value[0], schema.get("items", {}), f"{path}[]") if value else ([], [])
            )
        properties = schema.get("properties")
        if not isinstance(value, dict) or not properties:
            return [], []
        prefix = f"{path}." if path else ""
        if ELLIPSIS in value:
            return [], []  # exemple abrégé par son auteur
        missing = [f"{prefix}{key}" for key in value if key not in properties]
        extra = [f"{prefix}{key}" for key in properties if key not in value]
        for key in value.keys() & properties.keys():
            deeper = self.compare(value[key], properties[key], f"{prefix}{key}")
            missing += deeper[0]
            extra += deeper[1]
        return sorted(missing), sorted(extra)


def _json(text: str):
    """Tolère les commentaires et les points de suspension des contrats."""
    text = re.sub(r"(?m)^\s*(//.*|\.\.\.,?)$|(?<=[,\s{\[])//.*$", "", text)
    text = re.sub(r",?\s*\.\.\.\s*(?=[\]}])", "", text)
    text = re.sub(r",(\s*[\]}])", r"\1", text)
    return json.loads(text)


def _examples(text: str):
    """(titre de section, texte JSON) dans l'ordre du document."""
    titles = [(m.start(), m[1].replace("`", "")) for m in SECTION.finditer(text)]
    for match in EXAMPLE.finditer(text):
        title = [title for start, title in titles if start < match.start()][-1:]
        yield (title or ["Introduction"])[0], match[1]


def _is_page(value) -> bool:
    return isinstance(value, dict) and "results" in value and "count" in value


def _aligned(title: str, value, schemas: Schemas) -> Example | None:
    if _is_page(value):
        value = value["results"]
    if isinstance(value, list):
        value = value[0] if value else None
    if not isinstance(value, dict) or "detail" in value:
        return None  # une erreur : sa forme est vérifiée ailleurs
    name = schemas.closest(value, title)
    if name is None:
        return Example(title)
    return Example(title, name, *schemas.compare(value, schemas.components[name]))


def read_contract(path: Path, schemas: Schemas) -> Contract:
    text = path.read_text(encoding="utf-8")
    contract = Contract(path.stem)
    found = {
        (method, single)
        for method, url in ROUTE.findall(text)
        if "*" not in url
        for single in _alternatives(url)
    }
    contract.routes = sorted(found, key=lambda route: (route[1], route[0]))
    contract.unknown_routes = [
        r for r in contract.routes if (r[0], _shape(r[1])) not in schemas.routes
    ]
    for title, source in _examples(text):
        try:
            example = _aligned(title, _json(source), schemas)
        except json.JSONDecodeError:
            contract.unreadable.append(title)
            continue
        if example:
            contract.examples.append(example)
    return contract


def read_contracts(folder: Path, document: dict) -> list[Contract]:
    schemas = Schemas(document)
    names = sorted(p for p in folder.glob("*.md") if not p.stem.endswith("-ecarts"))
    skipped = ("README", "rapport-alignement")
    return [read_contract(path, schemas) for path in names if path.stem not in skipped]


def _names(fields: list[str]) -> str:
    return ", ".join(f"`{name}`" for name in fields) or "—"


def _status(contract: Contract) -> str:
    return f"**{contract.gaps} écart(s)**" if contract.gaps else "Conforme"


def _details(contract: Contract) -> list[str]:
    lines = [f"- **Route absente de l'API** : `{m} {url}`" for m, url in contract.unknown_routes]
    lines += [f"- Exemple illisible : {title}" for title in contract.unreadable]
    rows = [e for e in contract.examples if e.missing or e.extra or not e.schema]
    if rows:
        lines += [""] * bool(lines) + [
            "| Exemple du contrat | Schéma | Absents de l'API | En plus dans l'API |"
        ]
        lines += ["|---|---|---|---|"]
    for e in rows:
        schema = f"`{e.schema}`" if e.schema else "aucun ne ressemble"
        lines.append(f"| {e.title} | {schema} | {_names(e.missing)} | {_names(e.extra)} |")
    return lines


def to_markdown(contracts: list[Contract]) -> str:
    lines = [
        "# Alignement des contrats et de l'API",
        "",
        "> Fichier généré : ne pas le modifier. Le recréer avec "
        "`python manage.py compare_contracts`. Les écarts voulus sont expliqués dans "
        "`<module>-ecarts.md`.",
        "",
        "- Compare chaque contrat à [`openapi.yaml`](../openapi.yaml) : routes citées, et champs "
        "des exemples JSON, objets imbriqués compris.",
        "- **Absent de l'API** est un écart. **En plus** ne casse rien : le frontend ignore le "
        "champ tant qu'il n'en a pas besoin.",
        "- Ne compare ni les règles métier, ni les types, ni les textes sans exemple JSON.",
        "",
        "| Contrat | Routes | Exemples | Résultat |",
        "|---|---|---|---|",
    ]
    for c in contracts:
        lines.append(
            f"| [`{c.name}`]({c.name}.md) | {len(c.routes)} | {len(c.examples)} | {_status(c)} |"
        )
    for contract in contracts:
        if details := _details(contract):
            lines += ["", f"## {contract.name}", "", *details]
    return "\n".join(lines) + "\n"
