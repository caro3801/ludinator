# Futures fonctionnalités

Idées notées pour plus tard, pas encore conçues. Chacune passera par un brainstorming et une spec avant d'être développée.

- **Backoffice admin** (2026-12-20) : une vraie partie admin, sur ordinateur, pour créer et gérer l'édition, ses bénévoles, ses postes et ses activités. À trancher : une seule édition active, ou plusieurs éditions (consulter l'an dernier, copier ses postes et activités). Prévu après la page de connexion.
- **Bandeau d'annonce** (2026-12-20) : un message affiché en haut de l'app pour tout le monde (par exemple « Pluie : les activités extérieures passent sous la grande tente »).
- **Chat entre bénévoles** (2026-12-20, « peut-être ») : échanger des messages entre bénévoles dans l'app.
- **Keycloak de production** (2026-12-21) : NAS (Docker) ou Railway ; mode `start` en HTTPS, Postgres, realm sans comptes de dev, secret Google par secret Docker (NAS) ou variable chiffrée de la plateforme (Railway), **serveur d'e-mails et vérification de l'adresse** à la création du compte (évite qu'on crée un compte avec l'adresse d'un autre membre). Suite de la page de connexion faite en dev.
