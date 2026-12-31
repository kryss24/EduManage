# Contrat — Enregistrement idempotent des notes et conflits

- **Statut** : implémenté côté backend (`SCRUM-27`). Écarts : [`idempotence-ecarts.md`](idempotence-ecarts.md).
- **Complète** : [`grades.md`](grades.md), § 4.3. Un appel sans les champs ci-dessous garde le comportement déjà décrit.
- **But** : une grille saisie sans réseau part plus tard, parfois deux fois, alors que l'école a pu modifier les mêmes notes entre-temps.

## 1. Requête

`PUT /api/grades/grid/`, droits inchangés (`grades` niveau E, enseignant de la matière ou direction).

En-tête `Idempotency-Key: <uuid>` : une clé par lot. Le frontend renvoie le **même corps avec la même clé** tant qu'il n'a pas reçu de réponse.

```json
{
  "subject": "bbbbbbbb-0000-4000-8000-000000000001",
  "sequence": "33333333-0000-4000-8000-000000000006",
  "detect_conflicts": true,
  "grades": [
    {
      "student": "88888888-0000-4000-8000-000000000001",
      "value": 14.5,
      "base_updated_at": "2026-06-02T10:00:00Z"
    }
  ]
}
```

| Champ | Rôle |
|---|---|
| `detect_conflicts` | `true` : les conflits sont signalés ligne par ligne au lieu de refuser ou d'écraser |
| `base_updated_at` | `updated_at` de la note que l'enseignant avait sous les yeux ; `null` s'il n'y en avait pas |

## 2. Idempotence

- La clé est liée à l'utilisateur et à l'école. Même clé, même corps : la **première réponse** est renvoyée telle quelle, sans nouvelle écriture ni nouvelle entrée d'audit.
- Cette recherche passe **avant** le contrôle de verrouillage : un lot accepté puis suivi d'une soumission doit renvoyer son succès.
- Même clé, corps différent : `409` avec `code: "idempotency_key_reused"`.
- Deux requêtes simultanées avec la même clé : une seule écrit, l'autre attend sa réponse.
- La même clé protège l'envoi d'un appel ([`attendance.md`](attendance.md#7-cartes-scannées-et-envoi-différé)). L'heure d'envoi (`phone_time`), qui change à chaque essai, n'entre pas dans la comparaison du corps.
- Conservation : **au moins 48 h** (une grille vit 24 h sur l'appareil).

## 3. Réponse `200 OK`

```json
{
  "subject": "bbbbbbbb-0000-4000-8000-000000000001",
  "sequence": "33333333-0000-4000-8000-000000000006",
  "saved_count": 1,
  "error_count": 2,
  "results": [
    { "student": "…01", "status": "saved", "value": 14.5, "updated_at": "2026-06-10T08:12:00Z" },
    {
      "student": "…02",
      "status": "conflict",
      "code": "newer_value",
      "value": 15,
      "server_value": 6,
      "server_updated_at": "2026-06-10T08:00:00Z"
    },
    { "student": "…03", "status": "error", "value": 24, "error": "La note doit être comprise entre 0 et 20." }
  ]
}
```

| `code` | Condition |
|---|---|
| `sequence_locked` | Séquence soumise, validée ou publiée |
| `newer_value` | `updated_at` en base différent de `base_updated_at`, **et** valeur différente de celle envoyée |

- Une ligne en conflit n'est **jamais** écrite et ne bloque pas les autres.
- Comparaison et écriture se font dans la même transaction, ligne verrouillée (`select_for_update`).
- Une note supprimée entre-temps est un conflit : `server_value` et `server_updated_at` valent `null`.
- « Garder ma note » renvoie la ligne avec `base_updated_at` = `server_updated_at` et une nouvelle clé. Si la note a encore changé, un nouveau conflit est signalé.

## 4. Refus de tout le lot

| Code | Traitement par le frontend |
|---|---|
| `400`, `403`, `404`, `409` | Plus d'envoi automatique ; les notes restent visibles, « à départager » |
| `401` | Session à renouveler, puis même lot |
| `408`, `429`, `5xx`, réseau absent | Même lot, essais espacés |

## 5. Écart de la simulation

Le serveur simulé garde les clés en mémoire, jusqu'au rechargement de la page, et ne vérifie pas `idempotency_key_reused`.
