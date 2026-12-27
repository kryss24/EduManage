# Contrat d'API : informations légales et accords des parents (`SCRUM-42`)

- **Statut** : backend prêt (SCRUM-47), écrans sur données simulées.
- **But** : remplir les documents légaux sans toucher au code, et garder la preuve de ce que chaque parent a accepté.

## 1. Éditeur du site

| Route | Droits |
|---|---|
| `GET /api/publisher/` | Publique, sans connexion |
| `PATCH /api/publisher/` | `SUPER_ADMIN` seulement (`tenants` niveau A), sans `X-School-Id`. Autres rôles : `403` |

Une seule fiche pour tout le site. `PATCH` accepte une partie des champs, enlève les espaces au début et à la fin, et renvoie la fiche complète. La modification est journalisée.

| Champ | Limite | Sans lui, le site affiche `[À COMPLÉTER]` |
|---|---|---|
| `name`, `publication_director` | 150 | Oui |
| `address` | 200 | Oui |
| `city`, `country` | 100 | Oui |
| `contact_email` | 254, adresse valide | Oui |
| `host` : nom et adresse de l'hébergeur | 300 | Oui |
| `legal_form` | 100 | Non, la ligne n'apparaît pas |
| `trade_register`, `tax_id` | 50 | Non |
| `phone` | 20, numéro valide | Non |

Tous les champs sont du texte et valent `""` au départ. Rien n'est obligatoire à l'enregistrement : la fiche se remplit en plusieurs fois.

```json
{
  "name": "",
  "legal_form": "",
  "address": "",
  "city": "",
  "country": "",
  "trade_register": "",
  "tax_id": "",
  "publication_director": "",
  "contact_email": "",
  "phone": "",
  "host": "",
  "updated_at": null
}
```

## 2. Accords du parent

`GET /api/parent/consents/` et `PATCH /api/parent/consents/`, pour le rôle `PARENT` seulement (`403` sinon). Les conditions s'acceptent **une fois par compte**, pour toutes ses écoles. La photo se décide **enfant par enfant**.

```json
{
  "terms_version": "1",
  "accepted_version": null,
  "accepted_at": null,
  "children": [
    {
      "student_id": "88888888-0000-4000-8000-000000000001",
      "first_name": "Aline",
      "photo_consent": null
    }
  ]
}
```

- `terms_version` : version en vigueur, choisie par le serveur. Le texte est dans `frontend/src/features/legal/TermsPage.tsx`.
- `accepted_version` différente de `terms_version` : l'écran « Avant de commencer » s'affiche avant l'espace parent.
- `photo_consent` : `ALLOWED`, `REFUSED`, ou `null` sans réponse. Il ne bloque jamais l'accès.

`PATCH` reçoit `accepted_version`, `photo_consents` (`{ "<élève>": "REFUSED" }`), ou les deux :

- les enfants absents de `photo_consents` gardent leur choix ;
- élève qui n'est pas un enfant du compte, ou choix inconnu : `400` ;
- `accepted_version` différente de la version en vigueur : `409`, `code: "terms_outdated"` ;
- `accepted_at` est posé par le serveur, jamais reçu ;
- **chaque réponse est gardée dans un historique** (compte, version ou choix, date) : c'est la preuve de l'accord.

Le serveur n'interdit pas les autres routes à un parent qui n'a pas encore accepté : l'écran suffit.

## 3. Effet du refus de la photo

1. La photo sert au dossier, au bulletin et à la carte d'élève. Sans accord, ils sont faits **sans photo**.
2. Le refus **supprime** la photo de l'enfant concerné, **et de lui seul**.
3. `POST /api/students/{id}/photo/` répond alors `409`, `code: "photo_refused"`.
4. Pour un même enfant, **un seul parent qui refuse suffit**, même si l'autre est d'accord.
5. `photo_refused` (booléen) s'ajoute à chaque élève renvoyé à l'école, pour l'expliquer à l'écran. L'école ne sait pas quel parent a refusé, et un parent n'y voit que sa propre réponse.
   Un parent qui n'est plus rattaché à l'élève ne compte plus.
6. Sans réponse, ou pour un tuteur sans compte, l'école demande l'accord comme aujourd'hui.
