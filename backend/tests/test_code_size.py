"""Règle de lisibilité : aucune classe, fonction ni fichier trop long.

Seules les lignes de code comptent : ni les lignes vides, ni les commentaires,
ni les docstrings. Si ce test échoue, découper par responsabilité plutôt que
relever la limite. Voir `docs/regles-de-code.md`.
"""

import ast
import io
import tokenize
from pathlib import Path

import pytest

BACKEND = Path(__file__).resolve().parent.parent
MAX_FILE = 300
MAX_CLASS = 150
MAX_FUNCTION = 60
# Un test décrit souvent un scénario complet : seule sa longueur diffère.
MAX_TEST_FUNCTION = 100

_NOT_CODE = {
    tokenize.COMMENT,
    tokenize.NL,
    tokenize.NEWLINE,
    tokenize.INDENT,
    tokenize.DEDENT,
    tokenize.ENCODING,
    tokenize.ENDMARKER,
}


def _code_lines(source, tree):
    lines = set()
    for token in tokenize.generate_tokens(io.StringIO(source).readline):
        if token.type not in _NOT_CODE:
            lines.update(range(token.start[0], token.end[0] + 1))
    for node in ast.walk(tree):
        if isinstance(node, ast.Module | ast.ClassDef | ast.FunctionDef) and ast.get_docstring(
            node
        ):
            docstring = node.body[0]
            lines.difference_update(range(docstring.lineno, docstring.end_lineno + 1))
    return lines


def find_oversized(source, max_function=MAX_FUNCTION):
    """Liste `(nom, lignes, limite)` des éléments trop longs de `source`."""
    tree = ast.parse(source)
    lines = _code_lines(source, tree)
    sizes = [("fichier", len(lines), MAX_FILE)]
    for node in ast.walk(tree):
        if isinstance(node, ast.ClassDef | ast.FunctionDef):
            size = len(lines.intersection(range(node.lineno, node.end_lineno + 1)))
            is_class = isinstance(node, ast.ClassDef)
            sizes.append((node.name, size, MAX_CLASS if is_class else max_function))
    return [item for item in sizes if item[1] > item[2]]


def _python_files():
    for folder in ("apps", "config", "tests"):
        for path in sorted((BACKEND / folder).rglob("*.py")):
            if "migrations" not in path.parts:
                yield path


def test_no_oversized_code():
    problems = []
    for path in _python_files():
        name = path.relative_to(BACKEND)
        limit = MAX_TEST_FUNCTION if name.parts[0] == "tests" else MAX_FUNCTION
        problems += [
            f"{name} : {item} fait {size} lignes de code (maximum {maximum})"
            for item, size, maximum in find_oversized(path.read_text(encoding="utf-8"), limit)
        ]
    assert not problems, "Code à découper :\n" + "\n".join(problems)


@pytest.mark.parametrize(
    ("header", "maximum"), [("class Longue:", MAX_CLASS), ("def longue():", MAX_FUNCTION)]
)
def test_rule_detects_long_code_only(header, maximum):
    allowed = f"{header}\n" + "    x = 1\n" * (maximum - 1)
    padding = "\n    # commentaire\n" * 200
    assert find_oversized(allowed + padding) == []
    assert len(find_oversized(allowed + "    x = 1\n")) == 1
