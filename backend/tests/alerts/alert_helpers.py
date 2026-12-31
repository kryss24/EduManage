"""Raccourcis des tests des alertes sur les téléphones."""

import json
from dataclasses import dataclass, field

import http_ece
import requests

ALERTS = "/api/parent/alerts/"
DEVICES = f"{ALERTS}devices/"
ENDPOINT = "https://fcm.googleapis.com/fcm/send/abc"
ANDROID = "Mozilla/5.0 (Linux; Android 14)"


@dataclass
class Browser:
    private: object
    secret: bytes
    p256dh: str
    auth: str

    def subscription(self, endpoint=ENDPOINT) -> dict:
        return {"endpoint": endpoint, "p256dh": self.p256dh, "auth": self.auth}

    def read(self, body: bytes) -> dict:
        """Déchiffre comme le ferait le téléphone."""
        return json.loads(http_ece.decrypt(body, private_key=self.private, auth_secret=self.secret))


@dataclass
class Service:
    """Remplace Google, Apple ou Mozilla."""

    answer: int = 201
    calls: list = field(default_factory=list)

    def post(self, url, data=None, headers=None, **options):
        self.calls.append((url, data, headers))
        if self.answer == 0:
            raise requests.ConnectionError
        response = requests.Response()
        response.status_code, response._content = self.answer, b""
        return response


def enable(client, browser, endpoint=ENDPOINT, **fields):
    data = {**browser.subscription(endpoint), **fields}
    return client.post(DEVICES, data, format="json", HTTP_USER_AGENT=ANDROID)


def enabled(client, browser, endpoint=ENDPOINT):
    response = enable(client, browser, endpoint)
    assert response.status_code == 201, response.content
    return response.json()
