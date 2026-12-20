# Ludinator

Application web de gestion de festival. Fonctionne directement dans le navigateur, sans compte ni connexion.

---

## Pour les organisateurs

Ludinator est organisé en deux modules accessibles depuis le menu principal :

| Module | Description |
|--------|-------------|
| **Crew** | Gestion des bénévoles et des plannings de postes |
| **Fest** | Suivi des activités et comptage des entrées |

Chaque édition du festival est gérée indépendamment. Les données sont sauvegardées localement dans le navigateur — aucune installation requise pour les utilisateurs.

---

## Pour les développeurs

### Prérequis

- [Node.js](https://nodejs.org) ≥ 20
- [Bun](https://bun.sh) ≥ 1.0

### Installation

```bash
make install
```

### Commandes

```bash
make dev          # Lance Vite (frontend) + serveur Bun (WebSocket) en parallèle
make keycloak     # Lance Keycloak de dev (Docker) sur http://localhost:${KEYCLOAK_PORT:-8080}
make test         # Lance les tests une fois
make test-watch   # Lance les tests en mode watch
make build        # Génère le build de production dans dist/
make deploy       # Build + envoi vers le serveur + redémarrage Bun
```

### Identification (Keycloak)

L'identification passe par Keycloak (rôles de realm `admin` et `staff`). `make keycloak` lance un Keycloak **de dev uniquement** qui importe `keycloak/realm-ludinator.json` — ne jamais importer ce realm en production.

| Variable | Défaut | Rôle |
|----------|--------|------|
| `KEYCLOAK_PORT` | `8080` | Port de l'hôte publié par `docker-compose.yml` |
| `KEYCLOAK_URL` | `http://localhost:8080` | URL **publique, celle que le navigateur atteint** (c'est aussi l'émetteur des jetons) ; à changer avec `KEYCLOAK_PORT` |
| `KEYCLOAK_REALM` | `ludinator` | Realm |
| `KEYCLOAK_CLIENT_ID` | `ludinator-web` | Client public (PKCE) |
| `KEYCLOAK_ADMIN_CLIENT_ID` | `ludinator-admin` | Client technique (compte de service) |
| `KEYCLOAK_ADMIN_CLIENT_SECRET` | aucun | Secret du client technique ; sans lui, pas de client technique. En dev : `ludinator-admin-dev-secret` (**dev uniquement**) |

Comptes de dev, **dev uniquement** (mot de passe = identifiant) : `admin` (rôle admin), `staff` (rôle staff), `visiteur` (aucun rôle). Console Keycloak : `admin` / `admin`.

Le realm de dev autorise l'inscription libre et déclare le client technique `ludinator-admin` (compte de service avec `view-realm`, `view-users` et `manage-users` ; `manage-users` est large : un secret divulgué permet d'attribuer des rôles ou de réinitialiser des mots de passe, donc ne versionnez pas le secret en production). Pour réimporter le realm après une modification : `docker compose down -v` puis `make keycloak` (avec `KEYCLOAK_PORT=<port>` si le port n'est pas `8080`).

Le thème de connexion `ludinator` (`keycloak/themes/ludinator/login/`) est généré à partir du design system : `npm run keycloak-theme` (lancé aussi par `npm run tokens`). Pour brancher la connexion Google (identifiant dans `.env.keycloak`, secret dans `secrets/`, créés par `make keycloak`), suis `secrets/README.md` ; sans Google, la connexion par mot de passe fonctionne. Les passkeys ne marchent que sur `localhost` ou en HTTPS (« Ajouter une passkey » dans « Moi »).

Flux d'une commande : message `auth` (jeton) → `ConnectionGateway` (`canExecute`, refus par défaut d'une action absente de `PERMISSIONS`) → `CommandDispatcher`. Les commandes irréversibles (réinitialisation) passent par `WsClient.sendNow` et ne sont jamais mises en file hors ligne.

### Déploiement

Configurer les variables de déploiement (via variables d'environnement ou en tête du `Makefile`) :

```bash
DEPLOY_HOST=monserveur.o2switch.net
DEPLOY_USER=monuser
DEPLOY_PATH=~/www/ludinator
DEPLOY_PORT=22
```

Puis :

```bash
make deploy
```

Le serveur Bun doit être installé sur l'hôte distant. Le déploiement copie le frontend compilé via rsync et redémarre le processus serveur via SSH.

### Architecture

Le projet suit une **architecture hexagonale** stricte, organisée par module :

```
src/
  <module>/
    domain/       # Entités, value objects, agrégats — zéro dépendance technique
    application/  # Cas d'usage
    ports/        # Interfaces (stockage, événements UI)
    adapters/
      ui/         # Web Components, handlers DOM
      storage/    # localStorage / IndexedDB
  server/         # Serveur WebSocket Bun + dispatching des commandes
```

### Contribution

Le projet est développé en **TDD strict** :

1. Modéliser le domaine
2. Écrire les tests avant l'implémentation
3. Implémenter le minimum pour faire passer les tests
4. Refactoriser si besoin
5. Soumettre pour validation avant de continuer
