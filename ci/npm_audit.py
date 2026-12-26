"""Failles connues « élevées » ou « critiques » des dépendances du frontend.

`npm audit` ne sait pas ignorer une faille précise : les exceptions sont ici, avec
leur raison. Une exception devenue inutile fait échouer le contrôle.
"""

import json
import subprocess
import sys

BLOCKING = {"high", "critical"}
# Identifiant GitHub (GHSA-…) → raison. Exemple : aucune version corrigée, code non utilisé.
ACCEPTED: dict[str, str] = {}


def advisories(report: dict) -> dict[str, str]:
    """Identifiant → description. Un paquet touché par ricochet cite un autre paquet."""
    found = {}
    for package in report["vulnerabilities"].values():
        for cause in package["via"]:
            if isinstance(cause, dict) and cause["severity"] in BLOCKING:
                identifier = cause["url"].rsplit("/", 1)[1]
                found[identifier] = f"{cause['name']} ({cause['severity']}) : {cause['title']}"
    return found


def main() -> int:
    command = ["npm", "audit", "--json", "--package-lock-only"]
    result = subprocess.run(command, cwd="frontend", capture_output=True, text=True)
    report = json.loads(result.stdout or "{}")
    if "vulnerabilities" not in report:
        print(f"::error::npm audit n'a pas répondu : {report or result.stderr}")
        return 1
    found = advisories(report)
    for identifier, text in found.items():
        if identifier not in ACCEPTED:
            print(f"::error::{identifier} {text}. Corriger : npm audit fix (dans frontend/)")
    unused = ACCEPTED.keys() - found.keys()
    for identifier in unused:
        print(f"::error::Exception à retirer de ci/npm_audit.py : {identifier}")
    print(f"{len(found)} faille(s) élevée(s) ou critique(s), {len(ACCEPTED)} acceptée(s)")
    return bool(found.keys() - ACCEPTED.keys() or unused)


if __name__ == "__main__":
    sys.exit(main())
