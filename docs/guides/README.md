# Guides d'utilisation

Les guides sont dans l'application : lien « Aide » du menu, ou « Aide » dans le profil du parent. Chacun ne voit que ceux du rôle ouvert.

| Quoi | Où |
|---|---|
| Textes | `frontend/src/features/help/content/`, un fichier par rôle |
| Images | `frontend/public/captures/`, leurs tailles dans `features/help/shots.json` |
| Scènes photographiées | `frontend/scripts/help-shots/` |
| Fiche d'une page pour une école qui essaie | [`fiche-demarrage.html`](fiche-demarrage.html), [`fiche-demarrage.pdf`](fiche-demarrage.pdf) |

## Quand un écran change

1. Corriger le texte du guide : il reprend les mots exacts de l'écran.
2. Refaire les images, depuis `frontend/` :

```bash
npm run guides:captures                 # tout, environ 3 minutes
npm run guides:captures direction       # un rôle : direction, caisse, enseignant, parent
npm run guides:captures parent:profil   # une scène
```

`E2E_CHROMIUM=/usr/bin/chromium` utilise le navigateur déjà installé. Le script construit la démonstration, sans toucher à de vraies données. Il signale chaque scène où un bouton a changé de nom.

Un test échoue si une étape cite une image absente, ou si une image ne sert plus.

Les images ne sont pas gardées hors connexion : sans réseau, seul le texte s'affiche.

## Refaire la fiche en PDF

```bash
chromium --headless --no-pdf-header-footer --print-to-pdf=docs/guides/fiche-demarrage.pdf docs/guides/fiche-demarrage.html
```

Avant de la donner, remplir le contact `[À COMPLÉTER]`.
