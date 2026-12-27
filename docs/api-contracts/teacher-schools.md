# Contrat d'API : un enseignant, plusieurs écoles (`SCRUM-39`)

- **Statut** : `livré`, écrans et backend. Les écrans utilisent encore les données simulées. Détail : [`api-teachers-subjects.md`](../api-teachers-subjects.md#7-plusieurs-écoles).
- **Rôle autorisé** : `TEACHER` uniquement (`403` pour les autres).
- **Même principe que pour le parent** ([`parent.md`](parent.md), section 3), avec une différence : le parent voit toutes ses écoles ensemble, l'enseignant travaille dans **une école à la fois**.

## 1. Règles

1. **Un seul compte**, reconnu par son adresse e-mail. Chaque école garde sa propre fiche `Teacher` : téléphone, section, classes, salaire.
2. **Rien ne s'ouvre sans l'accord de l'enseignant.** Une école qui saisit une adresse déjà connue ailleurs crée une demande.
3. **Aucune école n'apprend que l'enseignant travaille ailleurs.** `POST /api/teachers/` répond la même chose, que l'adresse ait déjà un compte ou non.
4. **Une école ne coupe que son propre accès.** Les autres restent ouvertes.
5. **Les salaires restent séparés** : une école ne voit que ceux qu'elle verse.

## 2. École de travail : `X-School-Id`

- Chaque requête de l'enseignant porte l'école ouverte. Toute la réponse se limite à cette école.
- École inconnue, retirée ou pas encore acceptée : **`404`**, sans distinction.
- Sans l'en-tête : première école accessible.
- **Notes saisies hors connexion** : l'envoi porte l'école **de la grille**, même si une autre est ouverte à l'écran.

## 3. Routes

Ces trois routes **ignorent `X-School-Id`** : l'école ouverte vient peut-être d'être retirée, et l'enseignant doit pouvoir en choisir une autre.

### 3.1 `GET /api/teacher/schools/`

```json
{
  "results": [
    {
      "id": "11111111-0000-4000-8000-000000000001",
      "name": "École Les Palmiers",
      "city": "Douala",
      "currency": "XAF",
      "timezone": "Africa/Douala",
      "classrooms": ["CE1", "CE2"]
    }
  ],
  "requests": [
    {
      "id": "b7000000-0000-4000-8000-000000000001",
      "school_name": "École Les Lauriers",
      "created_at": "2026-06-11T08:00:00Z"
    }
  ]
}
```

- `results` : écoles actives, acceptées et non coupées. L'ordre est stable, car la couleur du registre en dépend.
- `classrooms` : noms des classes de l'enseignant dans l'année active.
- Les deux listes peuvent être vides. Un enseignant sans école doit quand même pouvoir se connecter pour répondre à une demande.

### 3.2 `POST /api/teacher/school-requests/{id}/accept/`

`200 { "ok": true }`. La fiche de l'école est reliée au compte.

### 3.3 `POST /api/teacher/school-requests/{id}/refuse/`

`200 { "ok": true }`. La demande disparaît ; la fiche reste dans l'école, sans compte relié.

Pour les deux : `404` si la demande n'existe pas, a déjà reçu une réponse ou vise quelqu'un d'autre.

## 4. Côté écran

- **Une école et aucune demande** : rien ne change, le tableau de bord s'ouvre directement.
- **Sinon** : page de choix après la connexion, puis étiquette « Vous travaillez à » dans le menu.
- Changer d'école ramène au tableau de bord : la page ouverte appartenait à l'école précédente.
- La dernière école ouverte est retenue **sur l'appareil** (IndexedDB) : identifiant, nom, devise et fuseau de l'école, aucune donnée d'élève. Elle sert à garder l'école après un rechargement et à la signaler à la connexion suivante.
