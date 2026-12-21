# Connexion avec Discord — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** « Continuer avec Discord » en bouton principal de la page de connexion Keycloak, Google en secondaire, secret Discord dans le coffre, en dev sur `localhost`.

**Architecture:** déclaratif, comme Google : un fournisseur générique `oauth2` dans `keycloak/realm-ludinator.json`, un secret monté par compose dans le coffre de fichiers, les boutons dans le thème `ludinator`. Les logos passent par le design system. Aucun changement dans l'app.

**Tech Stack:** Keycloak 26.4 (fournisseur « OAuth v2 », vault `file`), Docker Compose, FreeMarker, Vitest, Phosphor icons.

**Spec:** `docs/superpowers/specs/2026-12-21-login-discord-design.md` (validée le 2026-12-21), suite de `docs/superpowers/specs/2026-12-20-login-keycloak-design.md`. Référence : essai `spike-discord` (commit `1819aff`, rapport `.worktrees/spike-discord/SPIKE-REPORT.md`) — s'en inspirer, ne pas le fusionner.

## Global Constraints

- Toutes les règles du plan `docs/superpowers/plans/2026-12-21-login-keycloak.md` (section Global Constraints) restent valables : français, tutoiement, design system seulement, cibles ≥ 44 px, aucune valeur de secret écrite ni commitée, `KEYCLOAK_PORT=18080` pour les essais, ne pas toucher `docker-compose.override.yml`, `VIBE.md`, `ludinator.db`.
- Fournisseur : `alias: "discord"`, `providerId: "oauth2"`, `displayName: "Discord"`, `guiOrder: "1"` (Google `"2"`).
- Adresses : `https://discord.com/oauth2/authorize`, `https://discord.com/api/oauth2/token`, `https://discord.com/api/users/@me` ; `defaultScope: "identify email"` ; PKCE `S256` ; `clientAuthMethod: "client_secret_post"`.
- Claims : `id` → identifiant, `username` → nom d'utilisateur, `email` → e-mail ; aucun claim de prénom ni de nom ; `trustEmail: false` ; flux de première connexion `first broker login`.
- Secrets : `"clientId": "${DISCORD_CLIENT_ID}"` (`.env.keycloak`), `"clientSecret": "${vault.discord-client-secret}"` (fichier `secrets/ludinator_discord-client-secret`).
- Copie : « Continuer avec Discord » (principal), « Continuer avec Google » (secondaire).

## Review Focus

1. **Discord pas configuré** (fichiers vides) : Keycloak démarre, la connexion par mot de passe marche ; le bouton Discord mène à une page d'erreur Keycloak en français tutoyé, pas à un plantage (Task 2 vérif. en direct, Task 3 test des messages).
2. **E-mail Discord identique à un compte existant** : Keycloak demande la preuve (mot de passe) avant de relier, jamais de liaison automatique (Task 2 : `trustEmail: false` et flux par défaut testés).
3. **Prénom deviné depuis le pseudo** : jamais ; « Compléter ton profil » exige Prénom et Nom (Task 2 test des claims, vérif. en direct).
4. **Annulation sur Discord** (« Annuler » sur l'écran d'autorisation) : retour sur notre page d'erreur en français tutoyé (Task 3 test des clés).
5. **Logos qui divergent de Phosphor** : les tracés SVG du gabarit sont comparés aux fichiers Phosphor (Task 3).

---

### Task 1: Logos Discord et Google dans le design system

**Files:**
- Modify: `src/design-system/components/icons.ts`
- Test: `src/design-system/components/DsIcon.test.ts`
- Modify: `docs/design-system.md` (liste des noms d'icônes)

**Interfaces:**
- Produces: noms d'icônes `discord` (Phosphor `discord-logo`) et `google` (Phosphor `google-logo`) dans `IconName` / `ICONS`.

- [ ] **Step 1: Write the failing test** dans `DsIcon.test.ts` : `it('offers the Discord and Google logos')` — `<ds-icon name="discord">` et `<ds-icon name="google">` rendent un `<svg>` dont le `<path d>` est celui de `@phosphor-icons/core/assets/regular/discord-logo.svg` / `google-logo.svg`.
- [ ] **Step 2: Run** `npm test -- src/design-system/components/DsIcon.test.ts` → FAIL.
- [ ] **Step 3: Implement** selon `docs/design-system.md` « Ajouter une icône » ; ajouter les deux noms à la liste de la doc.
- [ ] **Step 4: Run** `npm test -- src/design-system` → PASS (le catalogue les montre automatiquement).
- [ ] **Step 5: Commit** `feat(design-system): Discord and Google logos`.

### Task 2: Fournisseur Discord et son secret

**Files:**
- Modify: `keycloak/realm-ludinator.json`, `docker-compose.yml`, `Makefile`, `.env.keycloak.example`, `secrets/README.md`
- Test: `keycloak/realm.test.ts`, `keycloak/secrets.test.ts`

**Interfaces:**
- Produces: fournisseur `alias: "discord"` (rendu par la boucle `social.providers` du thème, Task 3).

- [ ] **Step 1: Write the failing tests**
  - `realm.test.ts` : `it('declares Discord through the generic OAuth v2 provider')` — toutes les valeurs de Global Constraints (alias, providerId, displayName, guiOrder, les 3 adresses, scope, PKCE, clientAuthMethod, `userIDClaim: 'id'`, `userNameClaim: 'username'`, `emailClaim: 'email'`, `trustEmail: false`, flux `first broker login`, `clientId === '${DISCORD_CLIENT_ID}'`, `clientSecret === '${vault.discord-client-secret}'`) ; `it('never guesses first or last name from Discord')` — aucun des claims `givenNameClaim`, `familyNameClaim`, `fullNameClaim` ne désigne un claim que Discord renvoie (`username`, `global_name`, `id`, `email`) ; `it('Google stays, second')` — Google `guiOrder: '2'`. Étendre `no Google secret value anywhere in the realm` : toute valeur `clientSecret` d'un fournisseur commence par `${vault.`.
  - `secrets.test.ts` : compose monte `./secrets/ludinator_discord-client-secret` en secret ; le Makefile crée ce fichier vide (`chmod 600`) s'il manque, avant `docker compose up` ; `.env.keycloak.example` contient `DISCORD_CLIENT_ID=` sans valeur.
- [ ] **Step 2: Run** `npm test -- keycloak` → FAIL.
- [ ] **Step 3: Implement** (s'inspirer du commit `1819aff` de `spike-discord`). `secrets/README.md` : section Discord — Discord Developer Portal › New Application, OAuth2 › Redirects `http://localhost:${KEYCLOAK_PORT}/realms/ludinator/broker/discord/endpoint` (une URI par port), « Public Client » désactivé, aucun scope à cocher, Client ID dans `.env.keycloak`, secret via `read -rs` / `printf '%s'` dans `secrets/ludinator_discord-client-secret`, `chmod 600`, réimport (`docker compose down -v`) après un changement d'identifiant.
- [ ] **Step 4: Run** `npm test -- keycloak` → PASS. En direct, avec des valeurs factices seulement puis supprimées : `docker compose down -v && KEYCLOAK_PORT=18080 make keycloak` sans fichiers Discord → realm à 200 et connexion `staff`/`staff` OK ; avec un faux `DISCORD_CLIENT_ID`, la redirection du bouton Discord vers `discord.com` porte ce `client_id`, `scope=identify+email`, la bonne `redirect_uri` et `code_challenge_method=S256`. **Attention : un Keycloak de démo tourne peut-être sur 18080 depuis le worktree `login-keycloak` (projet compose `login-keycloak`) ; demander au contrôleur avant de l'arrêter, ou utiliser `KEYCLOAK_PORT=18083`.** `git status --short` propre de tout fichier de secret.
- [ ] **Step 5: Commit** `feat(keycloak): Discord sign-in through the generic OAuth v2 provider, secret in the vault`.

### Task 3: Boutons Discord et Google dans le thème

**Files:**
- Modify: `keycloak/themes/ludinator/login/template.ftl` (macro d'icône), `login.ftl`, `register.ftl`, `messages/messages_fr.properties`, `resources/css/login.css` si besoin (jetons seulement)
- Test: `keycloak/theme.test.ts`

**Interfaces:**
- Consumes: icônes `discord`, `google` (Task 1) ; fournisseurs `discord` (guiOrder 1) et `google` (guiOrder 2) (Task 2).

- [ ] **Step 1: Write the failing tests** (`theme.test.ts`)
  - `it('Discord is the primary provider button, the others secondary, each with its logo')` — dans `login.ftl` et `register.ftl`, la boucle des fournisseurs donne `ds-button--primary` quand `p.alias == "discord"` et `ds-button--secondary` sinon, et appelle la macro d'icône avec `p.alias` (ou équivalent) ;
  - `it('the provider labels pin the spec copy')` — `messages_fr.properties` : `doLogInWithDiscord=Continuer avec Discord`, `doLogInWithGoogle=Continuer avec Google` ;
  - `it('template logos are the Phosphor ones')` — chaque tracé `<path d>` de la macro d'icône de `template.ftl` (dont `discord` et `google`) est identique à celui du fichier Phosphor correspondant ;
  - `it('broker error messages are French, tu')` — les clés que Keycloak affiche quand Discord n'est pas configuré, refuse, ou quand la personne annule sur Discord existent dans `messages_fr.properties` (relever les clés exactes en direct : bouton Discord avec identifiant vide, et retour `error=access_denied` sur `/broker/discord/endpoint`) ; les gardes existantes (pas de « vous », pas d'apostrophe droite) s'y appliquent.
- [ ] **Step 2: Run** `npm test -- keycloak` → FAIL.
- [ ] **Step 3: Implement** ; logo décoratif (`aria-hidden`), libellé dans le bouton ; Discord en premier par `guiOrder`.
- [ ] **Step 4: Run** `npm test -- keycloak src/design-system`, puis `npm test`, `npm run type-check`, `npm run build` → PASS. En direct (même précaution de port que Task 2) : la page de connexion montre Discord puis Google, avec logos ; la page de création de compte aussi ; la page d'erreur Discord est en français tutoyé ; « Compléter ton profil » demande Prénom et Nom vides et obligatoires (via le faux Discord de l'essai si utile).
- [ ] **Step 5: Commit** `feat(keycloak): Discord first, Google second, with their logos`.

### Task 4: Documentation et démo

**Files:**
- Modify: `AGENTS.md` (section « Identification (Keycloak) » : Discord, `DISCORD_CLIENT_ID`, fichier de secret, bouton principal)

- [ ] **Step 1:** Mettre à jour AGENTS.md ; `git grep -nE 'GOCSPX-|client_secret=' -- . ':!*.example' ':!docs/superpowers/plans/*'` → aucune valeur de secret.
- [ ] **Step 2:** `npm test`, `npm run test:server`, `npm run type-check`, `npm run build` → verts.
- [ ] **Step 3: Commit** `docs: Discord sign-in`.
- [ ] **Step 4: CHECKPOINT démo avec l'utilisatrice** (contrôleur) : avec sa vraie application Discord — connexion Discord sur téléphone, « Compléter ton profil », compte « en attente » dans Admin › Comptes, relier un compte Discord à un compte e-mail existant (preuve demandée), Google toujours en secondaire. Attendre la validation.
