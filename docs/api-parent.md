# API — Espace parent, assistance et mots aux parents (SCRUM-21, SCRUM-38)

Contrats d'origine : [`parent.md`](api-contracts/parent.md) et [`school-notices.md`](api-contracts/school-notices.md) ; différences : [`parent-ecarts.md`](api-contracts/parent-ecarts.md) et [`school-notices-ecarts.md`](api-contracts/school-notices-ecarts.md).

## 1. Qui a accès

| Route | Direction | Enseignant | Parent | Caissier |
|---|---|---|---|---|
| `/api/parent/*` | 403 | 403 | **Ses enfants** | 403 |
| `/api/support-requests/*` | Oui | 403 | 403 | 403 |
| `GET /api/school-notices/` | Tous | Les siens | Publiés, pour lui | 403 |
| `POST`, `PATCH`, `DELETE /api/school-notices/` | Oui | Ses classes | 403 | 403 |
| `POST /api/school-notices/{id}/publish/`, `…/reject/` | Oui | 403 | 403 | 403 |

- L'espace parent est réservé aux offres Standard et Premium : sinon `403 plan_feature_unavailable`. Pour un parent de plusieurs écoles, celles dont l'offre ne le comprend pas sont simplement absentes. Avec l'offre Starter, l'école lit encore ses anciens mots mais n'en publie plus.
- Un `SUPER_ADMIN` a les droits de la direction (en-tête `X-School-Id`), pas ceux d'un parent.
- **Une seule porte** : `children_of(user)` (`apps/communications/children.py`). Aucune route `/api/parent/*` n'atteint un élève autrement, et un test le vérifie. L'enfant d'une autre famille répond `404`, comme un identifiant inconnu.

## 2. Enfants

| Route | Contenu |
|---|---|
| `GET /api/parent/children/` | École, nom, classe, année, enseignants FR et EN |
| `GET /api/parent/children/{id}/overview/?sequence=` | Moyenne, rang, cinq notes, évolution, résumé de la pension |
| `GET /api/parent/children/{id}/results/?sequence=&academic_year=` | Notes par matière, évolution, années de l'enfant et moyenne annuelle |
| `GET /api/parent/children/{id}/tuition/?academic_year=` | Tranches, paiements, prochaine échéance, adresse des reçus et années de l'enfant |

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
| `GET /api/parent/notifications/?school=` | Liste paginée, `unread_count` et `unread_by_school` ; les compteurs ignorent le filtre |
| `GET /api/parent/notifications/unread-count/` | Compteur seul, à interroger toutes les 60 s |
| `POST /api/parent/notifications/{id}/read/` | Marque comme lue |
| `POST /api/parent/notifications/read-all/` | Marque tout comme lu, ou une seule école (`{"school": "…"}`) |

| Évènement | Destinataires | `category` |
|---|---|---|
| Publication d'une séquence | Parents des élèves de la classe | `GRADES` |
| Paiement enregistré | Parents de l'élève | `PAYMENT` |
| Paiement annulé | Parents de l'élève | `PAYMENT` |
| Réponse à une demande | Le parent qui a écrit | `GENERAL` |
| Demande réglée pour l'école, accord du parent attendu | Le parent qui a écrit | `GENERAL` |
| Mot publié | Parents visés | `GENERAL` |
| Enfant absent ou en retard, à la fin de l'appel ([détails](api-contracts/alerts.md)) | Parents de l'élève | `ATTENDANCE` |
| Réponse à un motif d'absence | Parents de l'élève | `ATTENDANCE` |

- **Une seule par évènement et par parent**, garantie par la base, même avec deux enfants dans la classe.
- Seuls les comptes actifs sont notifiés.
- **Rien de sensible dans le texte** : ni note, ni montant, ni contenu d'un message, ni motif d'absence. Seule exception, décidée pour les alertes : le prénom de l'enfant et son absence. Un téléphone se prête et son écran se voit ; la page ouverte par `link` refait tous les contrôles.
- Un abonné en panne n'annule ni une publication, ni un paiement, ni son annulation.
- L'annulation d'un paiement ne donne ni le montant ni le motif, qui reste interne à l'école.
- La direction n'a pas de notifications : elle voit les demandes à traiter dans leur liste.

### Conservation : 180 jours
Lancée chaque nuit par `cron`, à installer sur le serveur : [`deploiement-cron.md`](deploiement-cron.md).

```
python manage.py delete_old_notifications
```

## 4. Demandes d'assistance

Une demande est un **échange**, suivi jusqu'à ce que le parent **et** l'école le disent réglé. Contrat complet : [`support-requests.md`](api-contracts/support-requests.md).

| Parent | École | Effet |
|---|---|---|
| `GET /api/parent/support-requests/` | `GET /api/support-requests/` | Liste, avec le début du dernier message |
| `POST /api/parent/support-requests/` | | Ouvre une demande |
| `GET …/{id}/` | `GET …/{id}/` | Tout l'échange |
| `POST …/{id}/messages/` | `POST …/{id}/messages/` | Ajoute un message |
| `POST …/{id}/resolve/` | `POST …/{id}/resolve/` | « C'est réglé pour moi » |

- **Le statut dit à qui est le tour** : `WAITING_SCHOOL`, `WAITING_PARENT`, puis `RESOLVED`.
- **Il faut les deux accords pour clore**, garanti par une contrainte de la base. Personne ne ferme seul.
- **Un nouveau message retire l'accord de l'autre**, qui ne peut donc pas avoir approuvé un texte qu'il n'a pas lu. L'auteur peut donner le sien avec son message (`"resolved": true`).
- Une demande sur un élève va à son école. Sans élève, `school` est obligatoire si le parent a plusieurs écoles (`400` sur `school`).
- Une demande réglée ne se rouvre pas (`409 support_request_resolved`) : le parent en écrit une nouvelle.
- Rien ne se ferme automatiquement : sans réponse du parent, la demande reste `WAITING_PARENT`.
- Un message envoyé n'est ni modifiable ni supprimable. Le parent voit « l'école », jamais le nom de la personne qui a écrit.
- **Par parent : cinq nouvelles demandes et vingt messages par heure**, essais refusés compris (`429`). Donner son accord n'est pas compté.
- Si l'école désactive `parents_can_write` : `403 parent_messages_disabled` pour écrire. Le parent peut encore lire et donner son accord.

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

Le profil change le **compte**, donc le nom que lisent ses écoles dans les demandes, pas la fiche tuteur de chacune. Cette fiche sert à rattacher les nouveaux élèves par numéro de téléphone : un parent qui la modifierait pourrait prendre le numéro d'une autre famille et recevoir son enfant.

## 7. Textes saisis

Stockés tels quels et renvoyés en JSON (`nosniff`), jamais interprétés comme du HTML. **Ils doivent être affichés comme du texte**, ce que React fait par défaut ; ne jamais utiliser `dangerouslySetInnerHTML`.

## 8. Audit

`create_support_request`, `write_support_message`, `resolve_support_request`, `create_school_notice`, `update_school_notice`, `publish_school_notice`, `reject_school_notice`, `delete_school_notice`, `update_own_profile`, `accept_school_access`, `refuse_school_access`. Le journal ne garde ni les textes ni les valeurs du profil.

## 9. Démonstration

`parent@ecole-demo-a.test` et `parent@ecole-demo-b.test` : deux enfants avec des résultats publiés, des notifications, un mot publié et trois demandes : une réglée, une qui attend le parent, une à traiter.

## 10. Plusieurs écoles

Un parent a **un seul compte**. `SchoolAccess` (`apps/accounts/models.py`) relie ce compte à chaque école ; `linked_schools(user)` (`apps/accounts/school_access.py`) est la seule réponse à « quelles écoles ? ».

| Route | Effet |
|---|---|
| `GET /api/parent/schools/` | Ses écoles (`results`) et celles qui attendent sa réponse (`requests`) |
| `POST /api/parent/school-requests/{id}/accept/` | Relie l'école au compte |
| `POST /api/parent/school-requests/{id}/refuse/` | Retire la demande ; la fiche de l'école reste, sans compte |

- **`/api/parent/*` réunit toutes les écoles** ; chaque objet porte `school` et `school_name`.
- **Routes partagées avec l'école** (`/school-settings/`, `/school-notices/`, `/payments/…`, reçu PDF) : une école à la fois, désignée par `X-School-Id`, sinon la première. Une école non reliée répond `404`, comme une école inconnue.
- **Avant l'accord, rien n'est partagé** : le parent ne voit que le nom de l'école, le prénom et l'initiale de l'élève. Aucune notification ne part.
- Un parent dont toutes les écoles ont coupé l'accès peut encore se connecter si une école attend sa réponse. `school` vaut alors `null` et seules les trois routes ci-dessus lui répondent.
- **Un parent qui travaille dans une école** (direction, enseignant, caisse) garde le même compte et change de rôle avec [`X-Space`](api-auth.md#en-tête-x-space). Il répond à une demande depuis n'importe lequel.

### Ce que l'école ne sait pas

Une école qui saisit une adresse connue ailleurs reçoit **la même réponse, la même trace d'audit et la même ligne** dans ses comptes que pour une adresse nouvelle. Un test compare les deux.

- Dans ses comptes et ses fiches, elle voit le nom et le téléphone **qu'elle a saisis**. Les modifier dans l'écran des comptes change ce qu'elle voit, jamais le compte ni la fiche du tuteur.
- Après l'accord seulement, une demande d'assistance porte le nom et le téléphone du compte.
- L'e-mail envoyé au parent ne nomme que l'école qui demande.
- Après un refus, sa fiche redevient sans compte. Elle peut donc comprendre que le parent a refusé.

**Limite** : une adresse connue, saisie pour un parent ou un enseignant dans l'écran des comptes (`POST /api/users/`), répond « déjà utilisée ». Passer par la fiche du tuteur ou de l'enseignant. La direction et la caisse n'ont pas de fiche : elles passent par cet écran, avec la même réponse que pour une adresse nouvelle.

## 11. À valider par l'école

1. Le parent garde l'accès aux résultats d'un enfant parti de l'école.
2. Une demande sans réponse du parent reste ouverte, sans limite de temps.
