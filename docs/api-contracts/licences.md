# Licences

Statut : backend prêt (SCRUM-47). Le frontend simule encore ces routes.

Le super administrateur compose les licences vendues aux écoles, dans **Paramètres > Licences**. **Rien n'est appliqué pour l'instant** : les limites du backend restent celles de [`plans.md`](../plans.md), et `School.plan` ne change pas.

## Droits

Toutes les routes : `SUPER_ADMIN` seulement (`403` sinon), sans `X-School-Id`.

## Routes

| Route | Effet |
|---|---|
| `GET /api/licences/` | Liste complète, sans pagination, dans l'ordre de création |
| `POST /api/licences/` | Crée ; `name` obligatoire. `201` |
| `PATCH /api/licences/{id}/` | `name`, `modules` et `includes`, tous facultatifs. Une liste reçue **remplace** l'ancienne |
| `DELETE /api/licences/{id}/` | `204` |

```json
{
  "id": "43000000-0000-4000-8000-000000000002",
  "name": "Standard",
  "modules": ["parent_space", "notices", "support_requests", "school_logo"],
  "includes": ["43000000-0000-4000-8000-000000000001"],
  "updated_at": "2026-12-27T08:00:00Z"
}
```

- `modules` : modules posés dans cette licence, **sans** ceux qu'elle reprend. Clés permises : `frontend/src/config/modules.ts`, liste unique à reprendre dans le backend.
- `includes` : « Contient tout de la licence X ». La reprise est **suivie** : un module ajouté à X arrive aussitôt dans les licences qui contiennent X, même par une autre.
- Un module peut être à la fois posé et repris : il ne compte qu'une fois.

## Erreurs

| Cas | Réponse |
|---|---|
| Nom vide, trop long (60) ou déjà pris, sans tenir compte des majuscules | `400`, `name` |
| Module inconnu | `400`, `modules` |
| Licence reprise introuvable | `400`, `includes` |
| Deux licences se contiendraient, même par une autre | `409`, `licence_cycle` |
| Suppression d'une licence reprise par une autre | `409`, `licence_included` |

## Plus tard, dans un autre ticket

1. Relier chaque école à une licence, à la place de `School.plan`. Une licence utilisée ne pourra alors plus être supprimée.
2. Faire du nombre de classes, d'élèves et de SMS un réglage de la licence.
3. Bloquer un module absent de la licence, **côté serveur** et à l'écran.
