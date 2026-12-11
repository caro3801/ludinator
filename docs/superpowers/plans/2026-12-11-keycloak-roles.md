# Identification Keycloak et rôles — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tout le monde s'identifie via Keycloak ; le serveur valide le jeton à la connexion WebSocket, ne montre rien aux connexions non identifiées et vérifie le rôle (`admin` / `staff`) sur chaque commande d'écriture ; l'interface s'adapte au rôle et le mot de passe admin disparaît.

**Architecture:** Côté serveur, un module `src/server/auth/` (domaine pur : identité, matrice des droits ; port `TokenVerifier` ; adaptateur `jose` sur le JWKS Keycloak) et une `ConnectionGateway` testable qui remplace la logique WebSocket inline de `server.ts` (poignée de main `auth`, état envoyé seulement après identification, contrôle du rôle et de l'expiration par commande). Côté client, un module `src/auth/` (type `CurrentUser`, port `AuthSession`, adaptateur `keycloak-js`), un `WsClient` qui s'identifie avant de vider sa file, et un `startApp()` du shell qui initialise une fois par page l'identité et la connexion. Keycloak de dev en Docker Compose avec un realm importé.

**Tech Stack:** TypeScript strict, Bun (serveur, `bun test`), Vite 8, Vitest + jsdom, `keycloak-js` 26.2, `jose` 6, Keycloak 26.2 (Docker), design system maison.

**Spec:** `docs/superpowers/specs/2026-12-10-ux-redesign-design-system-design.md` §4.2 (ADR-001), §4.3, §5, §6 étape 4, §8 (« Hors ligne et rôles »). Règles : `AGENTS.md`, `docs/design-system.md`.

## Global Constraints

- TDD strict, hexagonal, CQRS + Event Sourcing (AGENTS.md). Chaque commit vert : `npm test`, `bun test` (racine), `npm run test:server`, `npm run type-check`, `npm run build`.
- **Pas d'accès anonyme** : « une connexion non authentifiée ne voit ni n'écrit rien » — aucun message `state` avant identification réussie, aucune commande acceptée.
- Rôles **realm** Keycloak `admin` et `staff` ; un compte qui a les deux est `admin`.
- `CurrentUser` : `{ id, name, role: 'admin' | 'staff', volunteerId? }` (`volunteerId` reste vide dans ce plan).
- Validation du jeton côté serveur : signature via JWKS, émetteur, `azp` = id du client, expiration.
- **Le serveur vérifie le rôle sur chaque commande d'écriture**, refus par défaut d'une action inconnue. Matrice (spec §4.2) :
  - admin seul : créer / renommer / supprimer postes, bénévoles, activités, créneaux ; affecter / désaffecter ; administration (reset).
  - admin et staff : inscrire / désinscrire / modifier une inscription ; saisir / corriger des entrées.
- Hors ligne : la file existante est préservée ; à la reconnexion, le client s'identifie **avant** de rejouer la file ; « une commande refusée par le serveur est signalée par un message, jamais perdue en silence ».
- **Ne jamais sortir du design system** : toute nouvelle interface utilise les briques DS ; tout manque est d'abord ajouté au DS (test, catalogue, doc).
- Plus de dépendance CDN pour les écrans touchés (la page admin quitte Bootstrap).
- Libellés en français ; rôles affichés « Admin » / « Staff ».

## Décisions de ce plan (à valider en relisant)

1. **Découpage de l'étape 4** : ce plan couvre l'identification et les rôles. Le **lien compte ↔ bénévole** (« Mes créneaux », choix du nom, modification par un admin) fait l'objet du plan suivant, avec son module `accounts` côté serveur.
2. **Keycloak de dev** : `docker compose up -d keycloak` sur `http://localhost:8080`, realm `ludinator`, client public `ludinator-web` (PKCE S256). Comptes de dev : `admin`/`admin` (rôle admin, « Camille Admin »), `staff`/`staff` (rôle staff, « Sam Staff »), `visiteur`/`visiteur` (aucun rôle). Session SSO longue (12 h d'inactivité, 24 h max) pour un téléphone de festival ; jeton d'accès 5 min.
3. **Configuration unique côté serveur** : variables `KEYCLOAK_URL` (défaut `http://localhost:8080`), `KEYCLOAK_REALM` (`ludinator`), `KEYCLOAK_CLIENT_ID` (`ludinator-web`) ; le serveur les publie à `GET /auth-config.json` et le client les lit au démarrage (pas de variable de build).
4. **Protocole** : le navigateur ne peut pas poser d'en-tête sur un WebSocket ; le jeton part dans un premier message `{ type: 'auth', token }`, renvoyé à chaque reconnexion et quand le serveur répond `unauthenticated` (jeton expiré).
5. **Adaptateur factice** réservé aux tests (client et serveur) ; le dev utilise le Keycloak Docker — aucun contournement de l'identification dans le code livré.
6. **Crew** : `update.html` est supprimé ; `/` est en édition pour un admin, en lecture pour le staff (mécanisme `readonly-mode` existant). `/update.html` redirige vers `/`.
7. **Fest** : les zones de configuration de la page (carte « Nouvelle activité », onglet « Créneaux ») sont masquées pour le staff. Les boutons renommer / supprimer **à l'intérieur** des composants Fest restent visibles jusqu'à la refonte Fest (étape 6) ; le serveur les refuse et le shell affiche « Action refusée ».
8. **Page admin** : réécrite avec le design system (plus de Bootstrap) ; mot de passe supprimé ; réinitialisation par module avec **confirmation en ligne** (bouton puis « Confirmer la réinitialisation » / « Annuler »), pas de `confirm()` natif ni d'envoi différé, l'action étant irréversible.
9. **`/` selon le rôle** (staff → « Mes créneaux ») : reporté au plan suivant, l'écran n'existant pas encore.
10. **Hors périmètre, signalé** : `ResetModule` efface les événements du module (`clearModule`) avant d'enregistrer `ModuleResetInitiated`, contrairement à la règle « événements jamais supprimés » d'AGENTS.md. Inchangé ici, à reprendre dans un plan dédié.

## Review Focus

1. **Jeton expiré pendant une connexion ouverte** (jeton de 5 min, onglet ouvert toute la journée) — la commande est refusée `unauthenticated`, le client se ré-identifie et la rejoue ; rien n'est perdu. Tests : Task 5 (refus après `exp`), Task 8 (la commande reste dans la file et repart après ré-identification).
2. **Actions saisies hors ligne puis reconnexion** — la file n'est rejouée qu'après `auth` réussi, dans l'ordre. Test : Task 8.
3. **Compte sans rôle** (`visiteur`) — aucun état reçu, message clair « Votre compte n'a pas encore accès à Ludinator », bouton « Se déconnecter ». Tests : Task 5 (pas de `state`), Task 9 (notice).
4. **Staff qui forge une commande admin** (console) — `forbidden`, aucun événement ajouté, aucune diffusion, message côté client. Tests : Task 5, Task 8.
5. **Keycloak injoignable au chargement** (wifi du festival) — message « Service d'identification injoignable » avec « Réessayer », pas de page blanche ni de boucle de redirection. Tests : Task 7 (`unreachable`), Task 9 (notice).

---

### Task 1: Design system — `ds-notice`

**Files:**
- Create: `src/design-system/components/notice.css` ; Modify: `src/design-system/index.css`, `catalogue/catalogue.ts`, `catalogue.test.ts`, `docs/design-system.md` ; `tokens.ts` seulement si une paire de contraste manque.

**Interfaces:**
- Produces: bloc de message `<section class="ds-notice ds-notice--{info|warning|danger}" aria-labelledby="…">` avec `ds-notice__title` (titre `h2`), `ds-notice__body`, `ds-notice__actions` (boutons DS). Icône de ton via `<ds-icon>`, alignée sur `ds-status` : warning → `warning`, danger → `close` ; info → nouvelle icône Phosphor `info` ajoutée à `IconName`. L'information ne passe jamais par la seule couleur (icône + titre).

- [ ] **Step 1: Tests** — catalogue : section « Message » avec les trois tons, chaque notice a un titre relié par `aria-labelledby`, axe sans violation ; garde-fous existants verts ; paires de contraste de chaque ton (texte/fond, bordure/fond) présentes dans les deux thèmes.
- [ ] **Step 2:** FAIL. **Step 3:** CSS, catalogue, doc (quand l'utiliser : état bloquant d'une page, pas pour une confirmation passagère → toast). **Step 4:** PASS. **Step 5:** `git commit -m "feat(design-system): notice block"`

### Task 2: Keycloak de dev

**Files:**
- Create: `docker-compose.yml`, `keycloak/realm-ludinator.json`, `keycloak/realm.test.ts`
- Modify: `Makefile` (cible `keycloak`), `AGENTS.md` (commandes + section « Identification »), `README.md` si une section de démarrage existe, `vitest.config.ts` seulement si `keycloak/` n'est pas inclus.

**Interfaces:**
- Produces: Keycloak `quay.io/keycloak/keycloak:26.2`, `start-dev --import-realm`, port `8080:8080`, `KC_BOOTSTRAP_ADMIN_USERNAME=admin`, `KC_BOOTSTRAP_ADMIN_PASSWORD=admin`, realm monté en lecture seule dans `/opt/keycloak/data/import/`.
- Realm (valeurs de la décision 2) : rôles realm `admin`, `staff` ; client `ludinator-web` public, `standardFlowEnabled: true`, `directAccessGrantsEnabled: false`, attribut `pkce.code.challenge.method: "S256"`, `redirectUris` `http://localhost:5173/*` et `http://localhost:3000/*`, `webOrigins` correspondants, `post.logout.redirect.uris: "+"` ; `accessTokenLifespan: 300`, `ssoSessionIdleTimeout: 43200`, `ssoSessionMaxLifespan: 86400` ; utilisateurs `admin`, `staff`, `visiteur` avec mot de passe non temporaire, e-mail vérifié, prénom/nom pour que le jeton porte `name`.

- [ ] **Step 1: Test** `keycloak/realm.test.ts` (lecture du JSON) : realm `ludinator` ; rôles `admin` et `staff` ; client `ludinator-web` public, PKCE S256, pas de direct grant, redirections exactes ; `admin` a le rôle admin, `staff` le rôle staff, `visiteur` aucun ; durées de session ci-dessus. `docker-compose.yml` monte le fichier et passe `--import-realm` (lecture texte).
- [ ] **Step 2:** FAIL. **Step 3:** Fichiers + `make keycloak` + doc (démarrage, comptes de dev, variables `KEYCLOAK_*`). **Step 4:** PASS ; si Docker est disponible, `docker compose up -d keycloak` puis `curl -s http://localhost:8080/realms/ludinator/.well-known/openid-configuration` contient `"issuer":"http://localhost:8080/realms/ludinator"` (noter le résultat dans le rapport, ne pas bloquer si l'image ne peut pas être tirée).
- [ ] **Step 5:** `git commit -m "chore(auth): local Keycloak with ludinator realm"`

### Task 3: Rôles, identité et matrice des droits (domaine pur)

**Files:**
- Create: `src/shared/auth/role.ts` + test ; `src/server/auth/domain/Identity.ts` + test ; `src/server/auth/domain/permissions.ts` + test

**Interfaces:**
- `type Role = 'admin' | 'staff'` ; `ROLE_LABELS: Readonly<Record<Role, string>>` = `{ admin: 'Admin', staff: 'Staff' }` ; `roleFromClaims(claims: unknown): Role | null` (lit `realm_access.roles`, `admin` prime sur `staff`, tout autre format → `null`).
- `interface Identity { id: string; name: string; role: Role; expiresAt: number }` (ms) ; `identityFromClaims(claims: unknown): Identity | null` (`sub` → id ; `name` sinon `preferred_username` ; `exp` × 1000 ; `null` si `sub`, `exp` ou rôle manquant).
- `canExecute(role: Role, module: string, action: string): boolean`. Table `PERMISSIONS` : `crew` — toutes les actions actuelles (`CreateVolunteer`, `UpdateVolunteerName`, `DeleteVolunteer`, `CreatePost`, `UpdatePostName`, `DeletePost`, `AddSlotToPost`, `RemoveSlotFromPost`, `UpdateSlotInPost`, `AssignVolunteer`, `UnassignVolunteer`, `CopySlotsToPost`) → admin ; `fest` — `CreateActivity`, `UpdateActivityName`, `DeleteActivity`, `AddSlotToActivity`, `AddSubCounter`, `RemoveSubCounter` → admin ; `RegisterToActivity`, `CancelRegistration`, `UpdateRegistration`, `RecordSubCounterEntries`, `UpdateSubCounterBatch`, `DeleteSubCounterBatch` → admin et staff ; `admin` — `ResetModule` → admin. Inconnu → `false`.

- [ ] **Step 1: Tests**

```ts
expect(roleFromClaims({ realm_access: { roles: ['staff', 'admin'] } })).toBe('admin')
expect(roleFromClaims({ realm_access: { roles: ['staff'] } })).toBe('staff')
expect(roleFromClaims({ realm_access: { roles: ['offline_access'] } })).toBeNull()
expect(roleFromClaims({})).toBeNull()
expect(roleFromClaims('x')).toBeNull()
expect(identityFromClaims({ sub: 'u1', name: 'Sam Staff', exp: 100, realm_access: { roles: ['staff'] } }))
  .toEqual({ id: 'u1', name: 'Sam Staff', role: 'staff', expiresAt: 100_000 })
expect(identityFromClaims({ sub: 'u1', preferred_username: 'sam', exp: 1, realm_access: { roles: ['staff'] } })?.name).toBe('sam')
expect(identityFromClaims({ sub: 'u1', exp: 1, realm_access: { roles: [] } })).toBeNull()
expect(canExecute('staff', 'fest', 'RegisterToActivity')).toBe(true)
expect(canExecute('staff', 'fest', 'CreateActivity')).toBe(false)
expect(canExecute('staff', 'crew', 'AssignVolunteer')).toBe(false)
expect(canExecute('staff', 'admin', 'ResetModule')).toBe(false)
expect(canExecute('admin', 'admin', 'ResetModule')).toBe(true)
expect(canExecute('admin', 'crew', 'Inconnue')).toBe(false)
expect(canExecute('admin', 'constructor', 'toString')).toBe(false)
```
Plus un test de couverture : chaque `case` des `CrewCommandHandler` / `FestCommandHandler` (liste d'actions exportée par chaque handler, ex. `CREW_ACTIONS`, ou lecture des `case '…'`) figure dans `PERMISSIONS` — une action ajoutée sans droit fait échouer le test.

- [ ] **Step 2:** FAIL. **Step 3:** Implémenter (aucun import technique ; `Object.hasOwn` pour les recherches). **Step 4:** PASS. **Step 5:** `git commit -m "feat(auth): roles, identity and permission matrix"`

### Task 4: Vérification du jeton et configuration (serveur)

**Files:**
- Create: `src/server/auth/ports/TokenVerifier.ts`, `src/server/auth/adapters/JoseTokenVerifier.ts` + test, `src/server/auth/authConfig.ts` + test
- Modify: `package.json` (dépendance `jose`)

**Interfaces:**
- `interface TokenVerifier { verify(token: string): Promise<unknown> }` — renvoie les claims, rejette si invalide.
- `interface AuthConfig { url: string; realm: string; clientId: string; issuer: string; jwksUrl: string }` ; `readAuthConfig(env: Record<string, string | undefined>): AuthConfig` (défauts de la décision 3 ; `issuer` = `${url}/realms/${realm}` sans `/` doublé ; `jwksUrl` = `${issuer}/protocol/openid-connect/certs`) ; `publicAuthConfig(c: AuthConfig): { url; realm; clientId }`.
- `class JoseTokenVerifier implements TokenVerifier` — `constructor(opts: { issuer: string; clientId: string; keys: JWTVerifyGetKey })` ; vérifie signature, `iss`, `exp` (via `jwtVerify`), puis `azp === clientId`. `createJoseTokenVerifier(c: AuthConfig)` utilise `createRemoteJWKSet(new URL(c.jwksUrl))`.

- [ ] **Step 1: Tests** (`bun test`, clés générées avec `generateKeyPair('RS256')` et `createLocalJWKSet`, aucun réseau) : jeton valide → claims ; mauvaise signature, mauvais `iss`, `azp` différent, `exp` passé, chaîne quelconque → rejet. `readAuthConfig({})` donne les défauts ; `KEYCLOAK_URL='https://id.example.org/'` ne double pas le `/`.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. **Step 4:** PASS. **Step 5:** `git commit -m "feat(auth): JWKS token verification and auth config"`

### Task 5: Passerelle WebSocket identifiée (serveur)

**Files:**
- Create: `src/server/ConnectionGateway.ts` + test
- Modify: `src/server/server.ts` (délègue `open` / `message` / `close` à la passerelle ; `GET /auth-config.json` → `publicAuthConfig` ; `GET /update.html` → redirection 301 vers `/`), `src/server/CommandDispatcher.ts` (diffusion aux seuls clients identifiés), `vite.config.ts` (proxy `/auth-config.json` → `http://localhost:3000`)

**Interfaces:**
- Consumes: Task 3 (`identityFromClaims`, `canExecute`, `Identity`), Task 4 (`TokenVerifier`).
- `interface ConnectionData { identity: Identity | null }` (dans `ws.data`).
- `class ConnectionGateway` — `constructor(deps: { verifier: TokenVerifier; dispatcher: CommandDispatcher; resetModule: (module: ModuleName) => Promise<void>; now?: () => number })` ; `open(ws)`, `message(ws, raw: string | Buffer)`, `close(ws)` ; garde l'ensemble des connexions **identifiées** et le passe au dispatcher pour la diffusion.
- Messages (exacts) :
  - entrant `{ type: 'auth', token: string }` → succès : `ws.data.identity` posé, réponse `{ type: 'auth', ok: true, user: { id, name, role } }` puis les instantanés `state` ; jeton invalide → `{ type: 'auth', ok: false, error: 'invalid-token' }` ; jeton valide sans rôle → `{ type: 'auth', ok: false, error: 'no-role' }` (identité non posée).
  - commande sans identité, ou identité expirée (`now() >= expiresAt`) → `{ id, ok: false, error: 'unauthenticated' }`.
  - commande non permise → `{ id, ok: false, error: 'forbidden' }`, rien n'est ajouté au store.
  - `admin/ResetModule` `{ module }` permis → `resetModule(module)`, `{ id, ok: true }`, diffusion des instantanés aux connexions identifiées. Les actions admin `CheckAdminSetup`, `SetupAdmin`, `AdminLogin` n'existent plus (→ `forbidden`).
  - message non JSON ou sans forme reconnue → ignoré (avec `id` lisible : `{ id, ok: false, error: 'bad-request' }`), la passerelle ne lève jamais.
  - `open` n'envoie rien.

- [ ] **Step 1: Tests** (`bun test`, faux `ws` `{ data, send }`, faux vérificateur, store `:memory:`) : rien envoyé à l'ouverture ; commande avant `auth` → `unauthenticated` ; `auth` valide staff → réponse `auth` ok puis `state` crew et fest ; `auth` sans rôle → `no-role` et aucune `state` ; staff `crew/CreateVolunteer` → `forbidden`, store inchangé, aucune diffusion ; staff `fest/RegisterToActivity` → ok et diffusion **uniquement** aux connexions identifiées (une connexion ouverte non identifiée ne reçoit rien) ; identité expirée (`now` injecté) → `unauthenticated`, puis nouveau `auth` → la même commande passe ; admin `admin/ResetModule` → `resetModule` appelé et instantanés diffusés ; staff `admin/ResetModule` → `forbidden` ; `"pas du json"` → pas d'exception.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter, brancher dans `server.ts` (vérificateur `createJoseTokenVerifier(readAuthConfig(process.env))`). **Step 4:** PASS ; `curl -s localhost:3000/auth-config.json` → `{"url":"http://localhost:8080","realm":"ludinator","clientId":"ludinator-web"}` ; `curl -sI localhost:3000/update.html` → `301` + `Location: /`.
- [ ] **Step 5:** `git commit -m "feat(auth): authenticated WebSocket gateway with per-command role checks"`

### Task 6: Suppression du mot de passe admin (serveur)

**Files:**
- Modify: `src/server/application/usecases/ResetModule.ts` + test (`execute(module: ModuleName): Promise<void>`, plus de mot de passe)
- Delete: `src/server/adapters/handlers/AdminCommandHandler.ts` + test, `src/server/adapters/storage/SqliteAdminRepository.ts` + test, `src/server/application/ports/AdminRepository.ts`
- Modify: `src/server/server.ts` (construit `ResetModule(eventStore)` et passe `module => resetModule.execute(module)` à la passerelle ; plus de seconde connexion SQLite admin)

- [ ] **Step 1: Tests** — `ResetModule` sans mot de passe vide le module et enregistre `ModuleResetInitiated` (comportement actuel conservé) ; aucun fichier de `src/` ne contient `admin_password`, `AdminLogin`, `SetupAdmin` ni `validatePassword` (test de garde par lecture de fichiers).
- [ ] **Step 2:** FAIL. **Step 3:** Supprimer / simplifier. **Step 4:** PASS. **Step 5:** `git commit -m "refactor(admin): reset guarded by admin role instead of password"`

### Task 7: Session d'identification côté client

**Files:**
- Create: `src/auth/domain/CurrentUser.ts` + test, `src/auth/ports/AuthSession.ts`, `src/auth/adapters/KeycloakAuthSession.ts` + test, `src/auth/adapters/FakeAuthSession.ts`
- Modify: `package.json` (dépendance `keycloak-js`)

**Interfaces:**
- `interface CurrentUser { id: string; name: string; role: Role; volunteerId?: string }` ; `currentUserFromClaims(claims: unknown): CurrentUser | null` (même règle que `identityFromClaims`, via `roleFromClaims`).
- `interface AuthSession { readonly user: CurrentUser; getToken(): Promise<string>; logout(): Promise<void> }`.
- `type AuthStart = { kind: 'ready'; session: AuthSession } | { kind: 'no-role'; logout(): Promise<void> } | { kind: 'unreachable' }`.
- `startKeycloakSession(deps?: { fetchConfig?: () => Promise<{ url: string; realm: string; clientId: string }>; createKeycloak?: (c) => KeycloakLike }): Promise<AuthStart>` — lit `/auth-config.json` ; `init({ onLoad: 'login-required', pkceMethod: 'S256', checkLoginIframe: false })` ; échec de `fetch` ou de `init` → `unreachable` ; pas de rôle → `no-role`. `getToken()` = `updateToken(30)` puis `token` ; si le rafraîchissement échoue **et** que le jeton de rafraîchissement est lui-même expiré (`refreshTokenParsed.exp`) → `login()` (redirection) et rejet ; s'il échoue pour une autre raison (réseau, hors ligne) → rejet **sans** redirection, le `WsClient` réessaiera à la reconnexion. `logout()` → `logout({ redirectUri: location.origin + '/' })`.
- `class FakeAuthSession implements AuthSession` — `constructor(user: CurrentUser, token = 'fake-token')` (tests uniquement).

- [ ] **Step 1: Tests** (Keycloak simulé par un objet `KeycloakLike`) : `ready` avec `{ id, name, role }` depuis `tokenParsed` ; `no-role` pour `visiteur` ; `unreachable` si `fetchConfig` rejette et si `init` rejette ; `getToken` appelle `updateToken(30)` et renvoie le jeton courant ; échec de rafraîchissement avec jeton de rafraîchissement expiré → `login` appelé, promesse rejetée ; échec avec jeton de rafraîchissement encore valide (réseau) → rejet **sans** `login` ; `logout` redirige vers `/`.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. **Step 4:** PASS. **Step 5:** `git commit -m "feat(auth): Keycloak session and CurrentUser on the client"`

### Task 8: `WsClient` identifié

**Files:**
- Modify: `src/client/WsClient.ts` + tests (créer `src/client/WsClient.test.ts` s'il n'existe pas, avec un faux `WebSocket`)

**Interfaces:**
- `new WsClient(url: string, options?: { getToken?: () => Promise<string> })` — sans `getToken`, comportement actuel inchangé.
- À l'ouverture : envoie `{ type: 'auth', token: await getToken() }` ; ne passe `connected` à vrai, ne notifie et ne vide la file **qu'après** `{ type: 'auth', ok: true }`.
- `{ type: 'auth', ok: false, error }` → `onAuthFailed(cb: (error: string) => void)` notifié, pas de vidage, pas de boucle de reconnexion rapide (reconnexion avec le délai existant).
- Acquittement `{ ok: false, error: 'unauthenticated' }` → la commande **reste** dans la file, le client renvoie un `auth` avec un jeton neuf puis rejoue la file.
- Acquittement `{ ok: false, error }` autre (dont `forbidden`) → commande retirée de la file, promesse rejetée (comme aujourd'hui) et `onCommandRejected(cb: (r: { module: string; action: string; error: string }) => void)` notifié — y compris pour une commande rejouée depuis la file sans appelant en attente.
- `onAuthenticated(cb: (user: { id: string; name: string; role: Role }) => void)`.

- [ ] **Step 1: Tests** : aucun envoi de commande avant `auth` ok ; commandes mises en file hors ligne envoyées dans l'ordre après `auth` ok ; `unauthenticated` → la commande reste, un nouveau `auth` part (nouveau jeton), puis la commande est renvoyée et acquittée ; `forbidden` → file vidée de cette commande, `onCommandRejected` reçoit `{ module, action, error: 'forbidden' }` ; `auth` refusé → `onAuthFailed('no-role')`, file intacte ; sans `getToken`, les tests existants passent tels quels.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. **Step 4:** PASS. **Step 5:** `git commit -m "feat(client): authenticate the WebSocket before replaying the offline queue"`

### Task 9: Shell — utilisateur, rôle et démarrage commun

**Files:**
- Create: `src/shell/bootstrap.ts` + test, `src/shell/domain/roleVisibility.ts` + test
- Modify: `src/shell/adapters/ui/AppShell.ts` + test, `docs/design-system.md` si un nouveau motif d'usage est documenté

**Interfaces:**
- Consumes: Tasks 1, 7, 8.
- `AppShell` : propriété `user: CurrentUser | null` → le panneau « Moi » affiche le nom (titre) et le rôle (`ROLE_LABELS`), un bouton « Se déconnecter » qui émet l'événement `logout-requested` (bulles, composé) ; lien « Administration » **seulement** si `role === 'admin'` ; le lien « Modifier le planning Crew » disparaît. Propriété `problem: 'no-role' | 'unreachable' | null` → `ds-notice` dans le shell : `no-role` (ton warning) titre « Accès en attente », texte « Votre compte n'a pas encore accès à Ludinator. Demandez à un admin de vous attribuer un rôle. », action « Se déconnecter » ; `unreachable` (ton danger) titre « Service d'identification injoignable », texte « Vérifiez la connexion puis réessayez. », action « Réessayer » (recharge la page). Méthode `notifyRejected(): void` → toast « Action refusée : vous n'avez pas les droits nécessaires. » via `ds-toaster`.
- `roleVisibility.ts` : `isAllowed(required: string | null, role: Role): boolean` (`'admin'` → admin seulement ; absent → tous).
- `startApp(deps?: { start?: () => Promise<AuthStart>; createWs?: (getToken) => WsClient; shell?: AppShell | null; root?: ParentNode }): Promise<{ user: CurrentUser; ws: WsClient } | null>` — démarre la session ; `ready` → crée **le** `WsClient` de la page avec `getToken`, `shell.user = user`, `shell.connection = ws`, branche `logout-requested` → `session.logout()`, `onCommandRejected` → `shell.notifyRejected()`, masque (`hidden`) chaque élément `[data-requires-role]` non permis sous `root` ; `no-role` / `unreachable` → `shell.problem`, renvoie `null`.

- [ ] **Step 1: Tests** : shell admin → « Camille Admin », « Admin », lien Administration présent ; shell staff → pas de lien Administration ; aucun lien vers `/update.html` ; « Se déconnecter » émet `logout-requested` ; `problem = 'no-role'` → notice avec titre et bouton ; `notifyRejected()` → toast avec le texte exact ; `startApp` avec faux départ `ready` staff → `[data-requires-role="admin"]` masqué, élément sans attribut visible, renvoie `{ user, ws }` ; départ `no-role` → `null` et `shell.problem === 'no-role'` ; axe sans violation sur le shell avec notice.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. **Step 4:** PASS. **Step 5:** `git commit -m "feat(shell): signed-in user, role-aware menu and shared app start"`

### Task 10: Pages — Crew, Fest et Admin selon le rôle

**Files:**
- Create: `src/admin/admin.ts` (point d'entrée de la page : `startApp()` puis pose `ws` et `user` sur `<admin-panel>`)
- Modify: `src/crew/crew.ts` (`const app = await startApp(); if (!app) …` en tête ; `IS_READONLY = app.user.role !== 'admin'` ; plus de `new WsClient`), `src/fest/fest.ts` (idem), `fest.html` (`data-requires-role="admin"` sur la carte « Nouvelle activité » et sur l'onglet + le panneau « Créneaux »)
- Delete: `update.html` ; Modify: `vite.config.ts` (entrée `update` retirée), `Dockerfile` (`COPY` sans `update.html`), `src/shell/domain/navigation.ts` (plus de `/update.html`) + tests, `src/shell/pages.test.ts`
- Rewrite: `src/admin/ui/AdminPanel.ts` + test, `admin.html` (plus de Bootstrap CSS/JS ; `<main>` avec `<admin-panel>`)

**Interfaces:**
- Consumes: Task 9 (`startApp`).
- `AdminPanel` : reçoit `ws` et `user` (propriétés, posées par `src/admin/admin.ts`) ; `admin.html` charge `src/admin/admin.ts` à la place de `AdminPanel.ts` ; staff → `ds-notice` warning « Réservé aux admins » ; admin → titre `h1` « Administration », une ligne par module (`crew` « Crew », `fest` « Fest ») avec bouton `ds-button--danger` « Réinitialiser Crew » ; clic → confirmation en ligne : texte « Toutes les données Crew seront effacées. Cette action est irréversible. », boutons « Confirmer la réinitialisation » (danger) et « Annuler » ; confirmer → `ws.send('admin', 'ResetModule', { module })`, toast « Crew réinitialisé » ; échec → toast d'erreur. Focus : sur « Confirmer » à l'ouverture de la confirmation, retour au bouton d'origine après « Annuler ».

- [ ] **Step 1: Tests** : `pages.test.ts` — `update.html` n'existe plus et n'est cité ni dans `vite.config.ts` ni dans `Dockerfile` ; `admin.html` ne charge pas Bootstrap ; `fest.html` porte `data-requires-role="admin"` sur la carte de création et l'onglet Créneaux ; `crew.ts` et `fest.ts` n'instancient plus `WsClient` et appellent `startApp`. `AdminPanel.test.ts` — staff : notice ; admin : bouton → confirmation (focus sur « Confirmer ») → envoi `ResetModule` avec `{ module: 'crew' }` ; « Annuler » → rien envoyé, focus rendu ; axe sans violation ; aucun attribut `style`.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. **Step 4:** PASS ; suites, build, `curl` 200 sur `/`, `/fest.html`, `/admin.html`, 301 sur `/update.html` (serveur Bun).
- [ ] **Step 5:** `git commit -m "feat(auth): role-aware Crew, Fest and admin pages"`

### Task 11: CHECKPOINT — démo et relecture de branche

- [ ] `make keycloak` puis `make dev` ; se connecter successivement avec `admin`, `staff`, `visiteur` : nom et rôle dans « Moi », Crew en édition (admin) / lecture (staff), zones de configuration Fest masquées pour le staff, page admin (réinitialisation avec confirmation ; notice pour le staff), notice « Accès en attente » pour `visiteur`, déconnexion ; couper le serveur Bun, saisir une inscription en staff, relancer : la commande part après identification ; arrêter Keycloak et recharger : notice « Service d'identification injoignable ».
- [ ] Relecture finale de branche multi-angles (sécurité de l'identification, spec/archi, accessibilité, robustesse hors ligne).
- [ ] Attendre la validation avant le plan suivant (lien compte ↔ bénévole et « Mes créneaux »).
