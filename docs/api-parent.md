# API — Espace parent, assistance et mots aux parents (SCRUM-21)

Contrats d'origine : [`parent.md`](api-contracts/parent.md) et [`school-notices.md`](api-contracts/school-notices.md) ; différences : [`parent-ecarts.md`](api-contracts/parent-ecarts.md) et [`school-notices-ecarts.md`](api-contracts/school-notices-ecarts.md).

## 1. Qui a accès

| Route | Direction | Enseignant | Parent | Caissier |
|---|---|---|---|---|
| `/api/parent/*` | 403 | 403 | **Ses enfants** | 403 |
| `/api/support-requests/*` | Oui | 403 | 403 | 403 |
| `GET /api/school-notices/` | Tous | Les siens | Publiés, pour lui | 403 |
| `POST`, `PATCH`, `DELETE /api/school-notices/` | Oui | Ses classes | 403 | 403 |
| `POST /api/school-notices/{id}/publish/`, `…/reject/` | Oui | 403 | 403 | 403 |

- L'espace parent est réservé aux offres Standard et Premium : sinon `403 plan_feature_unavailable`. Avec l'offre Starter, l'école lit encore ses anciens mots mais n'en publie plus.
- Un `SUPER_ADMIN` a les droits de la direction (en-tête `X-School-Id`), pas ceux d'un parent.
- **Une seule porte** : `children_of(user)` (`apps/communications/children.py`). Aucune route `/api/parent/*` n'atteint un élève autrement, et un test le vérifie. L'enfant d'une autre famille répond `404`, comme un identifiant inconnu.

## 2. Enfants

| Route | Contenu |
|---|---|
| `GET /api/parent/children/` | Nom, classe, année, enseignants FR et EN |
| `GET /api/parent/children/{id}/overview/?sequence=` | Moyenne, rang, cinq notes, évolution, résumé de la pension |
| `GET /api/parent/children/{id}/results/?sequence=` | Notes par matière et évolution |
| `GET /api/parent/children/{id}/tuition/` | Tranches, paiements, prochaine échéance, adresse des reçus |

L'année est l'année active, sinon la dernière où l'enfant était inscrit. Un enfant parti reste visible.

### Résultats
- Ils viennent **uniquement des bulletins figés à la publication** : ni le barème, ni un coefficient, ni un nom de matière changés ensuite ne les modifient. L'appréciation de chaque matière est maintenant figée elle aussi.
- Une séquence non publiée est **absente** de `sequences`. La demander donne la même réponse qu'une séquence inconnue : la dernière publiée.
- `rank` et `class_average` valent `null` si l'école les masque (`parents_see_rank`, `parents_see_class_average`).
- **Aucun accès au PDF du bulletin**, ni lien ni route : le parent consulte, il ne télécharge pas.

### Pension
Une tranche se paie en autant de versements que voulu ; chaque paiement a son reçu (`receipt_url`), que le parent peut télécharger. Un paiement annulé reste affiché avec le statut `CANCELLED`. La note du caissier, son nom et le motif d'annulation ne sont pas envoyés.

## 3. Notifications

| Route | Effet |
|---|---|
| `GET /api/parent/notifications/` | Liste paginée et `unread_count` |
| `GET /api/parent/notifications/unread-count/` | Compteur seul, à interroger toutes les 60 s |
| `POST /api/parent/notifications/{id}/read/` | Marque comme lue |
| `POST /api/parent/notifications/read-all/` | Marque tout comme lu |

| Évènement | Destinataires | `category` |
|---|---|---|
| Publication d'une séquence | Parents des élèves de la classe | `GRADES` |
| Paiement enregistré | Parents de l'élève | `PAYMENT` |
| Réponse à une demande | Le parent qui a écrit | `GENERAL` |
| Mot publié | Parents visés | `GENERAL` |

- **Une seule par évènement et par parent**, garantie par la base, même avec deux enfants dans la classe.
- Seuls les comptes actifs sont notifiés.
- **Rien de sensible dans le texte** : ni note, ni montant, ni contenu d'un message. Un téléphone se prête et son écran se voit ; la page ouverte par `link` refait tous les contrôles.
- Un abonné en panne n'annule ni une publication ni un paiement.
- L'annulation d'un paiement ne notifie pas ; elle se voit dans la pension.

### Conservation : 180 jours
À lancer une fois par jour sur le serveur (`cron`). **Rien ne la lance encore dans le déploiement.**

```
python manage.py delete_old_notifications
```

## 4. Demandes d'assistance

- Le parent : `GET` et `POST /api/parent/support-messages/` avec `subject` (3 à 120 caractères), `description` (5 à 2 000) et `student` facultatif.
- L'école : `GET /api/support-requests/` (`status`, `student`, `parent`, `search`, `ordering`), puis `POST …/{id}/reply/` avec `{ "reply": "..." }` ou `POST …/{id}/close/`.
- `OPEN` → `ANSWERED` → `CLOSED`. **Une seule réponse** par demande ; pour continuer, le parent écrit une nouvelle demande. Une demande peut être fermée sans réponse.
- **Cinq demandes par heure** et par parent, essais refusés compris (`429`).
- Si l'école désactive `parents_can_write` : `403 parent_messages_disabled`. Les anciennes demandes restent lisibles.

| Code (`409`) | Sens |
|---|---|
| `support_request_already_answered` | Une réponse a déjà été envoyée |
| `support_request_closed` | La demande est fermée |

## 5. Mots aux parents

- Le statut vient du rôle : `PUBLISHED` pour la direction, `PENDING` pour un enseignant. Celui envoyé dans la requête est ignoré.
- Un enseignant ne vise qu'une de ses classes ou un de ses élèves (`400` sinon). Un mot sur un élève ne va qu'à ses parents.
- `publish` et `reject` renvoient le `updated_at` lu : si le mot a changé depuis, `409 notice_changed`. La direction ne publie donc jamais un texte qu'elle n'a pas relu.
- Un mot modifié après publication ne notifie que les nouveaux destinataires, et la notification est retirée à ceux qui ne le sont plus.

| Code | Sens |
|---|---|
| `409 notice_changed` | Changé ou déjà publié depuis la lecture |
| `409 notice_already_published` | Un enseignant ne touche plus à un mot publié |
| `400 notice_expired` | Le dernier jour d'affichage est passé |

## 6. Profil

`GET` et `PATCH /api/parent/profile/` : seuls `first_name`, `last_name` et `phone` se modifient. L'e-mail, le rôle et l'école envoyés sont ignorés.

Le profil change le **compte**, pas la fiche tuteur de l'école. Cette fiche sert à rattacher les nouveaux élèves par numéro de téléphone : un parent qui la modifierait pourrait prendre le numéro d'une autre famille et recevoir son enfant.

## 7. Textes saisis

Stockés tels quels et renvoyés en JSON (`nosniff`), jamais interprétés comme du HTML. **Ils doivent être affichés comme du texte**, ce que React fait par défaut ; ne jamais utiliser `dangerouslySetInnerHTML`.

## 8. Audit

`create_support_request`, `reply_support_request`, `close_support_request`, `create_school_notice`, `update_school_notice`, `publish_school_notice`, `reject_school_notice`, `delete_school_notice`, `update_own_profile`. Le journal ne garde ni les textes ni les valeurs du profil.

## 9. Démonstration

`parent@ecole-demo-a.test` et `parent@ecole-demo-b.test` : deux enfants avec des résultats publiés, des notifications, une demande avec réponse et une sans, un mot publié.

## 10. À valider par l'école

1. Le parent garde l'accès aux résultats d'un enfant parti de l'école.
2. Une seule réponse par demande.
3. Le paiement annulé ne prévient pas le parent.
