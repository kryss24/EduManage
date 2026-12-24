"""Envoi de messages aux utilisateurs, indépendamment du canal."""

from dataclasses import dataclass

from django.core.mail import EmailMultiAlternatives
from django.template.loader import render_to_string


@dataclass(frozen=True)
class Message:
    subject: str
    template: str  # chemin sans extension : `.txt` et `.html` doivent exister
    context: dict


class EmailChannel:
    def send(self, recipient, message: Message):
        email = EmailMultiAlternatives(
            subject=message.subject,
            body=render_to_string(f"{message.template}.txt", message.context),
            to=[recipient.email],
        )
        email.attach_alternative(
            render_to_string(f"{message.template}.html", message.context), "text/html"
        )
        email.send()


class SmsChannel:
    """Prévu par le cahier des charges, pas encore réalisé."""

    def send(self, recipient, message: Message):
        raise NotImplementedError("Le canal SMS n'est pas encore disponible.")


class Notifier:
    def __init__(self, channel=None):
        self.channel = channel or EmailChannel()

    def send(self, recipient, message: Message):
        self.channel.send(recipient, message)
