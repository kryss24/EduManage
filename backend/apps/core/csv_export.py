"""Export CSV envoyé au fil de l'eau, lisible par Excel et sans formule active."""

from __future__ import annotations

import csv
from collections.abc import Iterable
from itertools import batched

from django.http import StreamingHttpResponse
from rest_framework.renderers import JSONRenderer

SEPARATOR = ";"
BOM = "\ufeff"  # sans lui, Excel lit mal les accents
# Les quatre signes qui ouvrent une formule, et leur forme pleine chasse.
_FORMULA_STARTS = tuple("=+-@＝＋－＠")
_ROWS_PER_CHUNK = 200


class CsvRenderer(JSONRenderer):
    """Accepte `Accept: text/csv` ; le fichier lui-même est renvoyé tel quel."""

    media_type = "text/csv"
    format = "csv"


class _Echo:
    """Rend chaque ligne au lieu de l'écrire : rien ne s'accumule en mémoire."""

    def write(self, line: str) -> str:
        return line


def safe_cell(value):
    """Préfixe d'une apostrophe un texte qu'un tableur exécuterait comme formule."""
    if not isinstance(value, str):
        return value
    if value.lstrip().startswith(_FORMULA_STARTS) or value.startswith(("\t", "\r", "\n")):
        return f"'{value}"
    return value


def csv_lines(header: list[str], rows: Iterable[list]) -> Iterable[str]:
    writer = csv.writer(_Echo(), delimiter=SEPARATOR)
    yield BOM + writer.writerow(header)
    for chunk in batched(rows, _ROWS_PER_CHUNK):
        yield "".join(writer.writerow([safe_cell(cell) for cell in row]) for row in chunk)


def csv_response(header: list[str], rows: Iterable[list], filename: str) -> StreamingHttpResponse:
    """`filename` doit être fait de parties passées par `files.safe_name`."""
    response = StreamingHttpResponse(csv_lines(header, rows), content_type="text/csv")
    response["Content-Type"] = "text/csv; charset=utf-8"
    response["Cache-Control"] = "private, no-store"
    response["X-Content-Type-Options"] = "nosniff"
    response["Content-Disposition"] = f'attachment; filename="{filename}"'
    return response
