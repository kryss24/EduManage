"""Écrit `docs/api-contracts/rapport-alignement.md`."""

from pathlib import Path

import yaml
from django.conf import settings
from django.core.management.base import BaseCommand

from apps.core.contract_alignment import read_contracts, to_markdown

DOCS = Path(settings.BASE_DIR).parent / "docs"
REPORT = DOCS / "api-contracts" / "rapport-alignement.md"


class Command(BaseCommand):
    help = "Compare les contrats du frontend au schéma versionné docs/openapi.yaml."

    def add_arguments(self, parser):
        parser.add_argument("--output", type=Path, default=REPORT)

    def handle(self, *args, **options):
        document = yaml.safe_load((DOCS / "openapi.yaml").read_text(encoding="utf-8"))
        contracts = read_contracts(DOCS / "api-contracts", document)
        options["output"].write_text(to_markdown(contracts), encoding="utf-8")
        gaps = sum(contract.gaps for contract in contracts)
        self.stdout.write(self.style.SUCCESS(f"{len(contracts)} contrats, {gaps} écart(s)"))
