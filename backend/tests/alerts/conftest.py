"""Un navigateur de test, avec ses vraies clés, et le service qui transporte ses messages."""

import base64
import os

import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat

from tests.communications.conftest import (  # noqa: F401
    auth_client,
    child,
    classroom,
    direction,
    other_parent,
    parent,
    parent_user,
    school,
    sequence,
    students,
    subject,
)

from .alert_helpers import Browser, Service


def b64(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


@pytest.fixture(autouse=True)
def key(settings):
    settings.PUSH_PRIVATE_KEY = b64(
        ec.generate_private_key(ec.SECP256R1()).private_numbers().private_value.to_bytes(32, "big")
    )


@pytest.fixture
def browser():
    private, secret = ec.generate_private_key(ec.SECP256R1()), os.urandom(16)
    point = private.public_key().public_bytes(Encoding.X962, PublicFormat.UncompressedPoint)
    return Browser(private, secret, b64(point), b64(secret))


@pytest.fixture
def service(monkeypatch):
    fake = Service()
    monkeypatch.setattr("requests.Session.post", fake.post)
    return fake
