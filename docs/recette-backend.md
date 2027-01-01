# Recette du backend

> **À confirmer** : le cahier des charges n'est pas dans le dépôt. Les critères ci-dessous sont repris des prompts et du code, qui les citent ; les libellés exacts restent à comparer au document original.

Tests relatifs à `backend/tests/`. « Couvert » : un test automatique échoue si le critère n'est plus respecté. Pour lancer ceux d'un critère : `pytest -k SEC_02`.

| Critère | Exigence | Test ou procédure | Statut |
|---|---|---|---|
| **AUTH-01** | Connexion et tableau de bord en moins de 3 s | `test_acceptance.py::test_AUTH_01_main_pages_answer_in_time_for_a_large_school` : mot de passe vérifié comme en production, 600 élèves, moins de 1,5 s pour les deux réponses | **Partiel** : la part du serveur est couverte. Le réseau et l'affichage sont à mesurer une fois le frontend branché |
| **AUTH-02** | Droits conformes à la matrice | `accounts/test_permissions_matrix.py`, `academics/test_api_permissions_matrix.py`, `core/test_routes.py` (toutes les routes, [`routes.md`](routes.md)) | Couvert |
| **FIN-01** | Reçu numéroté, créé avec le paiement, sans trou ni doublon | `finance/test_api_payments.py::test_FIN_01_receipt_numbers_are_never_reused`, `finance/test_payment_concurrency.py::test_FIN_01_simultaneous_receipts_have_no_gap_nor_duplicate` | Couvert |
| **FIN-02** | Le cumul payé ne dépasse jamais la tranche, même en plusieurs versements | `finance/test_api_payments.py::test_FIN_02_never_more_than_the_installment`, `finance/test_payment_concurrency.py::test_FIN_02_simultaneous_payments_never_exceed_the_installment` | Couvert |
| **FIN-03** | Taux de recouvrement exact | `finance/test_dues.py::test_FIN_03_collection_rate_is_exact`, `finance/test_api_accounts.py::test_FIN_03_summary` | Couvert |
| **FIN-04** | Impression du reçu | Interface. Le PDF imprimé est vérifié par `reports/test_api_receipt_pdf.py` | Couvert par le frontend |
| **NOTE-01** | Moyenne recalculée dès l'enregistrement | `grades/test_api_grid.py::test_NOTE_01_averages_are_recomputed_in_the_write_response` | Couvert |
| **NOTE-02** | Bulletin complet, signé, conforme aux notes publiées | `reports/test_api_report_card_pdf.py` (`…shows_everything`, `…is_signed`, `…never_changes`) | **Partiel** : contenu couvert ; mise en page à relire sur papier |
| **SEC-01** | Aucune donnée d'une autre école | `pytest -k SEC_01` (tous les modules), toute la suite rejouée derrière la Row-Level Security en CI (`backend-rls`) | Couvert dans l'application. **À faire** : activer la seconde barrière sur le serveur ([`rls.md`](rls.md)) |
| **SEC-02** | Actions sensibles journalisées avec leur auteur | `pytest -k SEC_02` (paiements, salaires, notes, suppressions), `accounts/test_api_users.py::test_update_and_role_change_are_audited` | Couvert |

## Autres exigences

| Exigence | Test ou procédure | Statut |
|---|---|---|
| Session coupée après 8 h d'inactivité | `accounts/test_refresh.py::test_refresh_session_expires_after_8h_of_inactivity` (temps simulé) et `…rotation_extends_session_by_8h_each_time` | Couvert |
| Blocage après 5 échecs de connexion | `accounts/test_login.py::test_login_lockout_after_five_consecutive_failures` | Couvert |
| Limitations de débit | `accounts/test_throttling.py` | Couvert |
| En-têtes de sécurité, démarrage refusé si la configuration est dangereuse | `core/test_security_headers.py`, `core/test_production_settings.py`, `check --deploy` en CI | Couvert |
| Notes saisies hors connexion, sans perte ni doublon | `grades/test_api_grid_offline.py` | Couvert |
| Un compte, plusieurs rôles : un seul ouvert, droits jamais additionnés, rien sans accord | `communications/test_posts.py`, `communications/test_spaces.py` | Couvert |
| Un rôle coupé sans toucher aux autres ; toujours un administrateur | `accounts/test_api_user_roles.py` | Couvert |
| Personne n'encaisse à la caisse pour son propre enfant | `finance/test_own_child.py` | Couvert |
| Validation de ses propres notes mentionnée au journal | `grades/test_own_grades.py` | Couvert |
| Aucun téléchargement de bulletin par un parent | `reports/test_api_report_card_pdf.py::test_a_parent_never_downloads_the_report_card_of_their_child` | Couvert |
| Nouvelle année : rien avant la création, tout ou rien ensuite, aucun élève décidé sans moyenne complète | `rollover/test_creation.py`, `rollover/test_pupils.py` | Couvert |
| Impayés d'une année archivée encore payables | `finance/test_api_payments.py::test_debts_of_an_archived_year_can_still_be_paid` | Couvert |
| Aucune donnée personnelle envoyée à l'extérieur | `core/test_monitoring.py`, `core/test_request_log.py` | Couvert |
| 200 utilisateurs en même temps | [`performance.md`](performance.md) | Voir le rapport |
| Sauvegardes quotidiennes gardées 30 jours, restauration | [`deploiement.md`](deploiement.md) | **Partiel** : restauration vérifiée en local ; la sauvegarde automatique est prête et essayée en CI, reste à installer sur le serveur |

## Essais manuels avant l'ouverture

1. Envoyer une vraie invitation et un vrai « mot de passe oublié » avec le serveur SMTP définitif.
2. Imprimer un reçu et un bulletin sur papier A4, puis relire les accents, le logo, la signature et le cachet.
3. Provoquer une erreur sur le serveur et la retrouver dans Sentry, sans donnée personnelle.
4. Restaurer la dernière sauvegarde du serveur dans une base d'essai.
