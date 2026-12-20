# Secrets locaux de Keycloak (dev)

Ce dossier reçoit le secret du client Google, lu par le coffre de fichiers de Keycloak
(`--vault=file --vault-dir=/run/secrets`). Tout ce dossier est ignoré par git, sauf ce README :
n'y mets jamais rien d'autre que des secrets, et ne les commite jamais.

| Quoi | Où | Lu comment |
| --- | --- | --- |
| Identifiant du client Google (pas secret) | `.env.keycloak`, à la racine : `GOOGLE_CLIENT_ID=…` | variable d'environnement, substituée dans `${GOOGLE_CLIENT_ID}` **à l'import du realm** |
| Secret du client Google | `secrets/ludinator_google-client-secret` (le secret seul, sans retour à la ligne) | coffre Keycloak, `${vault.google-client-secret}`, **relu à chaque connexion Google** |

Le nom du fichier est `<realm>_<clé>` : realm `ludinator`, clé `google-client-secret`.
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
