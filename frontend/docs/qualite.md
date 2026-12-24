# Qualité frontend : poids, accessibilité, robustesse

## 1. Budgets de poids

| Mesure (gzip) | Limite | Relevé F7 |
|---|---|---|
| JS chargé au démarrage | 200 Ko | 122,4 Ko |
| Chaque page ou module chargé à la demande, dépendances comprises | 120 Ko | 64,7 Ko au plus (Chart.js) |

- `npm run build && npm run verify:prod` mesure et échoue en cas de dépassement ; la CI l'exécute à chaque PR.
- Calcul : `scripts/budgets.mjs` (testé par `scripts/budgets.test.mjs`). Le code partagé déjà chargé au démarrage n'est pas recompté.
- Les tableaux de bord sont dessinés en SVG et CSS, sans bibliothèque. Chart.js reste réservé aux écrans qui l'utilisaient déjà et se charge à la demande.
- En cas de dépassement : charger l'écran avec `lazy()`, puis chercher la dépendance ajoutée. Ne pas relever la limite sans accord de l'équipe.

## 2. Accessibilité

**Automatique** : `src/test/accessibility.test.tsx` passe axe sur les écrans principaux ; les deux tableaux de bord et la connexion ont leurs propres tests. Tout nouvel écran doit être ajouté à la liste `SCREENS`.

jsdom ne calcule pas les couleurs : **les contrastes se vérifient dans un navigateur** (extension axe DevTools ou Lighthouse).

**Revue manuelle avant une PR qui touche l'interface**

1. Parcourir l'écran au clavier : ordre logique, focus toujours visible.
2. Ouvrir chaque fenêtre : le focus y entre, y reste, puis revient au bouton d'ouverture (`Modal` s'en charge).
3. Provoquer une erreur : elle est annoncée (`Alert`) et reliée au champ (`Input`).
4. Contrôler l'écran à 360 px : pas de défilement horizontal de la page ; un tableau large défile dans une zone atteignable au clavier.
5. Vérifier contrastes et textes en français.

**Graphiques** : passer par `ChartFigure`, qui impose un titre, un état vide et une version en tableau. La couleur n'est jamais seule à porter l'information (légende, valeur ou lettre).

## 3. Robustesse

| Situation | Comportement |
|---|---|
| Erreur dans une page | `RouteErrorBoundary` : message et bouton Réessayer, le menu reste utilisable |
| Code d'une page impossible à charger | Message et bouton Recharger |
| Hors connexion, grille préparée | Notes gardées sur l'appareil, nombre en attente affiché, envoi au retour du réseau ([`hors-ligne.md`](hors-ligne.md)) |
| Hors connexion, autres écrans | Bandeau permanent ; un enregistrement échoue tout de suite avec un message, sans envoi différé caché |
| Coupure pendant le rafraîchissement du jeton | La session est conservée |
| Session expirée pendant l'utilisation | Mot de passe redemandé par-dessus la page ; la saisie est conservée, l'enregistrement est à relancer |

## 4. Tests de bout en bout

`npm run test:e2e` construit la démo dans `dist-e2e/`, la sert et joue `e2e/` dans Chromium (job `frontend-e2e` en CI). Pour utiliser un Chromium déjà installé : `E2E_CHROMIUM=/usr/bin/chromium npm run test:e2e`.

- Parcours : connexion par rôle, notes en ligne et hors connexion, conflit, paiement sans doublon, espace parent à 360 px, installation, effacement à la déconnexion.
- axe, **contrastes compris**, sur les écrans de la direction, la saisie et les grilles hors connexion.
- Affichage de la connexion sur réseau lent (1,6 Mbit/s, 150 ms) : **10 s** au plus à la première visite, **4 s** ensuite. Le build testé contient les mocks : la production est plus légère.

## 5. Écarts connus

- **Graphiques SVG et CSS** : le détail au survol (`title`) n'est pas accessible au clavier. Les mêmes valeurs sont dans la version en tableau.
- **Rechargement de la page** : une saisie non enregistrée est perdue, même sur une grille préparée ; il faut appuyer sur Enregistrer.
- **Lecteurs d'écran** : aucun essai réel avec NVDA, VoiceOver ou TalkBack.
- **Fiches détaillées, saisie des notes, Mon compte, Paramètres** : titres et couleurs alignés, mise en page d'origine conservée.
- **Images sources du logo** dans `public/` (1,7 Mo) : jamais chargées par l'application, mais copiées dans `dist/`.
