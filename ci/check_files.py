"""Fichiers interdits dans le dépôt, qui est public : réglages réels, clés, sauvegardes de base.

Regarde tous les fichiers suivis par git, et tous ceux ajoutés par la PR même s'ils
sont supprimés ensuite : l'historique les garderait. Usage : `check_files.py [base]`.
"""

import re
import subprocess
import sys

MAX_BYTES = 2 * 1024 * 1024
FORBIDDEN = {
    "réglages réels (.env)": re.compile(r"(^|/)\.env(\.(?!example$)[^/]*)?$"),
    "clé ou certificat": re.compile(
        r"\.(pem|key|p12|pfx|jks|keystore|ppk)$|(^|/)id_(rsa|dsa|ecdsa|ed25519)$", re.I
    ),
    "sauvegarde ou base de données": re.compile(
        r"\.(dump|bak|sqlite3?|db|pgdump|backup)$|\.sql\.\w+$", re.I
    ),
    "identifiants d'un service": re.compile(
        r"(^|/)(credentials|service[-_]account)[^/]*\.json$|(^|/)\.(npmrc|pypirc|netrc)$", re.I
    ),
}
# Seuls fichiers SQL admis : des scripts, jamais un export de données.
SQL_ALLOWED = {"docs/rls/roles.sql", "ci/fingerprint.sql"}


def git(*args: str) -> str:
    return subprocess.run(["git", *args], check=True, capture_output=True, text=True).stdout


def problem(path: str, size: int) -> str | None:
    for reason, pattern in FORBIDDEN.items():
        if pattern.search(path):
            return reason
    if path.lower().endswith(".sql") and path not in SQL_ALLOWED:
        return "fichier SQL non déclaré dans SQL_ALLOWED"
    if size > MAX_BYTES:
        return f"trop gros ({size / 1e6:.1f} Mo, limite {MAX_BYTES / 1e6:.1f} Mo)"
    return None


def tracked() -> dict[str, int]:
    lines = git("ls-tree", "-r", "-l", "-z", "HEAD").split("\0")
    entries = (line.split("\t", 1) for line in lines if line)
    return {path: int(meta.split()[3]) for meta, path in entries if meta.split()[1] == "blob"}


def added_since(base: str) -> dict[str, int]:
    names = git("log", "--diff-filter=AMR", "--name-only", "-z", "--format=", f"{base}..HEAD")
    return {name: 0 for name in names.split("\0") if name.strip()}


def main() -> int:
    files = {**(added_since(sys.argv[1]) if sys.argv[1:] else {}), **tracked()}
    found = {path: reason for path, size in files.items() if (reason := problem(path, size))}
    for path, reason in sorted(found.items()):
        print(f"::error file={path}::Fichier interdit, {reason} : {path}")
    print(f"{len(files)} fichiers vérifiés, {len(found)} interdit(s)")
    return bool(found)


if __name__ == "__main__":
    sys.exit(main())
