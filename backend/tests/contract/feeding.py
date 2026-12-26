"""Donne de vrais identifiants aux requêtes générées.

Un UUID au hasard n'existe jamais : chaque essai s'arrêterait à un 404.
"""

import copy

from tests.contract.world import FIELDS, PATHS, World

JSON_FIRST = ("application/json", "multipart/form-data")


def _is_uuid(schema: dict) -> bool:
    return schema.get("format") == "uuid" or "[0-9a-f" in schema.get("pattern", "")


class RequestFeeder:
    """Copie les schémas des requêtes ; ceux des réponses restent intacts."""

    def __init__(self, document: dict, world: World):
        self.document = copy.deepcopy(document)
        self.schemas = self.document["components"]["schemas"]
        self.world = world
        self.known = {}

    def _ids(self, model) -> dict:
        if model not in self.known:
            self.known[model] = self.world.ids(model)
        ids = self.known[model]
        return {"type": "string", "enum": ids} if ids else {"type": "string", "format": "uuid"}

    def feed(self, schema: dict, name: str, model=None):
        model = model or FIELDS.get(name)
        if _is_uuid(schema) and model:
            return self._ids(model) | {k: v for k, v in schema.items() if k == "nullable"}
        if reference := schema.get("$ref"):
            return {"$ref": self._copy_component(reference, name)}
        fed = dict(schema)
        if "properties" in schema:
            fed["properties"] = {k: self.feed(v, k) for k, v in schema["properties"].items()}
        if "items" in schema:
            fed["items"] = self.feed(schema["items"], name)
        for key in ("allOf", "oneOf", "anyOf"):
            if key in schema:
                fed[key] = [self.feed(part, name) for part in schema[key]]
        return fed

    def _copy_component(self, reference: str, name: str) -> str:
        original = reference.rsplit("/", 1)[1]
        if original.endswith("Sent"):
            return reference
        if f"{original}Sent" not in self.schemas:
            self.schemas[f"{original}Sent"] = {}  # coupe une éventuelle boucle
            self.schemas[f"{original}Sent"] = self.feed(self.schemas[original], name)
        return f"#/components/schemas/{original}Sent"

    def _operation(self, path: str, operation: dict):
        model = next((m for prefix, m in PATHS.items() if path.startswith(f"{prefix}{{id}}")), None)
        # L'école est choisie par le compte de l'essai, pas au hasard.
        parameters = [p for p in operation.get("parameters", []) if "$ref" not in p]
        for parameter in parameters:
            target = model if parameter["name"] == "id" else None
            parameter["schema"] = self.feed(parameter["schema"], parameter["name"], target)
        operation["parameters"] = parameters
        if body := operation.get("requestBody"):
            media = next(m for m in JSON_FIRST if m in body["content"])
            content = body["content"][media]
            body["content"] = {media: content | {"schema": self.feed(content["schema"], "")}}

    def result(self) -> dict:
        for path, operations in self.document["paths"].items():
            for operation in operations.values():
                self._operation(path, operation)
        return self.document
