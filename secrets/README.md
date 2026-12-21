# Secrets locaux de Keycloak (dev)

Ce dossier reçoit les secrets des clients Google et Discord, lus par le coffre de fichiers de Keycloak
(`--vault=file --vault-dir=/run/secrets`). Tout ce dossier est ignoré par git, sauf ce README :
n'y mets jamais rien d'autre que des secrets, et ne les commite jamais.

| Quoi | Où | Lu comment |
| --- | --- | --- |
| Identifiant du client Google (pas secret) | `.env.keycloak`, à la racine : `GOOGLE_CLIENT_ID=…` | variable d'environnement, substituée dans `${GOOGLE_CLIENT_ID}` **à l'import du realm** |
| Secret du client Google | `secrets/ludinator_google-client-secret` (le secret seul, sans retour à la ligne) | coffre Keycloak, `${vault.google-client-secret}`, **relu à chaque connexion Google** |
| Identifiant de l'application Discord (pas secret) | `.env.keycloak` : `DISCORD_CLIENT_ID=…` | variable d'environnement, substituée dans `${DISCORD_CLIENT_ID}` **à l'import du realm** |
| Secret du client Discord | `secrets/ludinator_discord-client-secret` (le secret seul, sans retour à la ligne) | coffre Keycloak, `${vault.discord-client-secret}`, **relu à chaque connexion Discord** |

Le nom du fichier est `<realm>_<clé>` : realm `ludinator`, clé `google-client-secret` (ou `discord-client-secret`).
Le secret n'est ni dans le realm, ni dans la base Keycloak, ni dans l'environnement du conteneur.

## Sans Google

Rien à faire : `make keycloak` crée `secrets/ludinator_google-client-secret` vide et
`.env.keycloak` depuis `.env.keycloak.example` s'ils manquent. Keycloak démarre, la connexion
par mot de passe marche ; le bouton « Continuer avec Google » affiche une erreur.

## Brancher Google, pas à pas

1. **Google Cloud Console** › API et services › Identifiants › Créer des identifiants ›
   ID client OAuth, type **Application Web** (ou reprends ton client existant).
2. **URI de redirection autorisée** : `http://localhost:${KEYCLOAK_PORT}/realms/ludinator/broker/google/endpoint`,
   avec ton port Keycloak, par exemple `http://localhost:18080/realms/ludinator/broker/google/endpoint`
   si tu lances `KEYCLOAK_PORT=18080 make keycloak` (`8080` par défaut). Si tu changes de port,
   ajoute la nouvelle URI chez Google.
3. **Lance une fois `make keycloak`** (avec ton `KEYCLOAK_PORT`) pour créer les deux fichiers : `.env.keycloak` (copie de `.env.keycloak.example`, valeur vide) et le fichier de secret (vide).
4. **Identifiant** : dans `.env.keycloak`, remplis `GOOGLE_CLIENT_ID=` avec l'identifiant
   (`….apps.googleusercontent.com`).
5. **Secret** : écris-le dans le fichier sans retour à la ligne final (Keycloak lit le fichier tel quel) et
   sans qu'il reste dans l'historique du shell :

   ```bash
   read -rs GOOGLE_SECRET            # colle le secret puis Entrée (rien ne s'affiche)
   printf '%s' "$GOOGLE_SECRET" > secrets/ludinator_google-client-secret
   unset GOOGLE_SECRET
   ```

6. **Droits** : les deux fichiers lisibles par toi seul·e :

   ```bash
   chmod 600 secrets/ludinator_google-client-secret .env.keycloak
   ```

   Le conteneur Keycloak tourne avec l'uid 1000 : si ton uid n'est pas 1000 (`id -u`), il ne
   pourra pas lire le fichier en `600`. Remède sous Linux : `sudo chown 1000 secrets/ludinator_google-client-secret`
   (Docker Desktop sous macOS n'est pas concerné).
7. **Réimporte le realm** (l'identifiant n'est lu qu'à l'import) :

   ```bash
   docker compose down -v && KEYCLOAK_PORT=<ton port> make keycloak
   ```

   (`8080` par défaut ; sans `KEYCLOAK_PORT`, lance simplement `make keycloak`.)

8. Vérifie : `git status --short` ne doit montrer ni `.env.keycloak` ni le fichier de secret.

## Changer l'identifiant ou le secret plus tard

- **Nouvel identifiant** : modifie `.env.keycloak`, puis `docker compose down -v` et
  `make keycloak` (réimport du realm ; les comptes créés à la main dans Keycloak sont perdus).
- **Nouveau secret** : pas de réimport. Réécris le fichier comme à l'étape 5, puis
  `docker compose restart keycloak` (nécessaire si ton éditeur a remplacé le fichier au lieu de
  le réécrire : le conteneur verrait encore l'ancien).

## Sans Discord

Comme pour Google : `make keycloak` crée `secrets/ludinator_discord-client-secret` vide s'il
manque, et `DISCORD_CLIENT_ID=` reste vide. Keycloak démarre, la connexion par mot de passe
marche ; le bouton « Continuer avec Discord » mène à une page d'erreur.

## Brancher Discord, pas à pas

1. **Discord Developer Portal** (<https://discord.com/developers/applications>) › **New Application**,
   donne-lui un nom (par exemple « Ludinator dev »).
2. **OAuth2 › Redirects** : ajoute `http://localhost:${KEYCLOAK_PORT}/realms/ludinator/broker/discord/endpoint`,
   avec ton port Keycloak, par exemple `http://localhost:18080/realms/ludinator/broker/discord/endpoint`.
   Une URI par port : si tu changes de port, ajoute la nouvelle URI chez Discord.
3. **OAuth2** : laisse **Public Client** désactivé (Keycloak garde le secret). Aucun scope à cocher
   dans le portail : Keycloak demande lui-même `identify email`. Le générateur d'URL d'OAuth2 ne sert pas.
4. **Lance une fois `make keycloak`** (avec ton `KEYCLOAK_PORT`) pour créer `.env.keycloak` et le
   fichier de secret vide.
5. **Identifiant** : copie le **Client ID** (OAuth2 › Client information) dans `.env.keycloak`,
   à la ligne `DISCORD_CLIENT_ID=`. Si ton `.env.keycloak` existait déjà avant Discord, cette
   ligne n'y est pas (`make` ne copie l'exemple que si le fichier manque) : **ajoute-la** toi-même.
6. **Secret** : OAuth2 › **Reset Secret**, puis écris-le sans retour à la ligne final et sans qu'il
   reste dans l'historique du shell :

   ```bash
   read -rs DISCORD_SECRET           # colle le secret puis Entrée (rien ne s'affiche)
   printf '%s' "$DISCORD_SECRET" > secrets/ludinator_discord-client-secret
   unset DISCORD_SECRET
   ```

7. **Droits** : lisibles par toi seul·e (même remarque sur l'uid 1000 que pour Google) :

   ```bash
   chmod 600 secrets/ludinator_discord-client-secret .env.keycloak
   ```

8. **Réimporte le realm** (l'identifiant n'est lu qu'à l'import ; les comptes créés à la main dans
   Keycloak sont perdus) :

   ```bash
   docker compose down -v && KEYCLOAK_PORT=<ton port> make keycloak
   ```

9. Vérifie : `git status --short` ne doit montrer ni `.env.keycloak` ni le fichier de secret.

Changer plus tard : comme pour Google. **Nouvel identifiant** : `.env.keycloak`, puis
`docker compose down -v` et `make keycloak` (réimport du realm ; les comptes créés à la main dans
Keycloak sont perdus). **Nouveau secret** : réécris le fichier comme à
l'étape 6, puis `docker compose restart keycloak`, sans réimport.

Discord ne fournit ni prénom ni nom : à la première connexion Discord, Keycloak affiche
« Compléter ton profil » et demande Prénom et Nom. L'e-mail Discord n'est pas tenu pour vérifié
(`trustEmail: false`) : si un compte existe déjà avec cette adresse, Keycloak demande de prouver
que c'est le tien avant de les relier.
