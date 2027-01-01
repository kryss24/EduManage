# Tâches planifiées (`cron`)

La sauvegarde de la base à 1 h 30 ([`deploiement-vps.md`](deploiement-vps.md)), et `delete_old_notifications`, qui supprime les notifications de plus de 180 jours, chaque nuit à 2 h 15, et `delete_old_usage`, qui supprime la mesure d'usage de plus de 100 jours, à 2 h 25.

`run_checks` cherche les situations à vérifier des écoles en Premium ([contrat](api-contracts/checks.md)) : toutes les 15 minutes, et sur les huit derniers jours à 2 h 35.

`record_hours` relève les cours donnés par les vacataires des écoles en Premium ([contrat](api-contracts/payroll.md)), toutes les 15 minutes, pour les trois derniers jours. Ouvrir la page « Heures » les relève aussi ; la tâche évite qu'un emploi du temps modifié entre-temps ne fasse perdre un cours.

| Fichier | Rôle |
|---|---|
| `deploy/cron/edumanage` | Horaires |
| `deploy/cron/run.sh` | Lance la commande dans le conteneur de l'API, évite deux passages en même temps, écrit le résultat dans le journal système |

## Installer

Sur le serveur, en `root`, une fois le projet déployé avec le dossier `deploy/` :

```sh
install -o root -g root -m 644 deploy/cron/edumanage /etc/cron.d/edumanage
```

- Changer `EDUMANAGE_DIR` dans `/etc/cron.d/edumanage` si le projet n'est pas dans `/opt/edumanage`.
- Le nom du fichier installé ne doit pas contenir de point : `cron` l'ignorerait.
- Si le service de l'API ne s'appelle pas `backend`, ajouter une ligne `BACKEND_SERVICE=<nom>`.
- `run.sh` est exécuté en `root` : lui et ses dossiers parents ne doivent être modifiables que par `root`.

## Vérifier

```sh
EDUMANAGE_DIR=/opt/edumanage sh /opt/edumanage/deploy/cron/run.sh delete_old_notifications
journalctl -t edumanage-cron
```

La ligne attendue est `delete_old_notifications : N notification(s) supprimée(s).` Un échec est écrit avec la priorité `err`.

Sauter une nuit est sans conséquence : le passage suivant supprime tout ce qui a dépassé la limite.

## Ajouter une tâche

Une ligne de plus dans `deploy/cron/edumanage` suffit. La commande doit pouvoir être relancée sans dommage.
