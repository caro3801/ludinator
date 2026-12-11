# Crew — Comptes (plan 1 sur 3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un admin valide les comptes Keycloak en attente depuis la page Admin de Ludinator : il donne l'accès staff et relie le compte à un bénévole (proposé par nom, ou créé avec le nom Keycloak) ; l'inscription libre est ouverte.

**Architecture:**
- Le lien compte ↔ bénévole est un fait du domaine Crew, event-sourcé : commandes `LinkAccount` / `UnlinkAccount`, événements `AccountLinked` / `AccountUnlinked`, projection `accountLinks`.
- Les comptes et les rôles restent dans Keycloak, lus et modifiés par un port serveur `UserDirectory`. L'adaptateur passe par l'API d'administration Keycloak avec un compte technique.
- Ces données sont exposées uniquement à l'admin par deux routes HTTP Bearer, jamais diffusées sur la WebSocket. Côté client, un port `AccountsApi` (adaptateur HTTP) alimente un composant `<admin-accounts>` construit avec le design system.

**Tech Stack:** TypeScript, Web Components (light DOM), Vitest + jsdom (`npm test`), Bun + `bun test` (serveur), `jose` (déjà là), Keycloak 26.2 (Docker, import de realm).

**Spec:** `docs/superpowers/specs/2026-12-11-crew-planning-design.md` (§5.6, §5.9, §5.10, §5.11 point 1), qui amende `docs/superpowers/specs/2026-12-10-ux-redesign-design-system-design.md` §4.2.

**Point de départ :** `main` **après la fusion de `ux-keycloak`** (phase 4). Le plan s'appuie sur ce qu'elle livre :
- `ConnectionGateway`, `permissions.ts` (`PERMISSIONS`, `canExecute`), `identityFromClaims`, `TokenVerifier` / `createJoseTokenVerifier`, `readAuthConfig` ;
- `CurrentUser`, `AuthSession.getToken()` ;
- `startApp()` (`src/shell/bootstrap.ts`), `AppShell.problem` ;
- la page Admin réécrite (`src/admin/admin.ts`, `AdminPanel` avec `ws` et `user`).

Si un nom diffère à la fusion, suivre le code fusionné et le noter dans le ledger.

## Global Constraints

- TDD strict, un commit par tâche ; `npm test` (jamais `npx vitest` nu), `npm run test:server`, `npm run type-check`, `npm run build` verts avant chaque commit.
- Architecture hexagonale ; **CQRS + Event Sourcing** : toute écriture du domaine = commande → événement → projection, testés d'abord. Les rôles Keycloak ne sont **pas** des événements (Keycloak fait foi).
- **Jamais hors du design system** : composants et jetons seulement, pas d'attribut `style`, pas de Bootstrap ; ce qui manque s'ajoute d'abord au design system (test, paire de contraste si couleur, section du catalogue, `docs/design-system.md`).
- Libellés en français, exacts tels que fixés dans les tâches.
- Le serveur vérifie le rôle de chaque écriture, refus par défaut. `LinkAccount` et `UnlinkAccount` : **admin seulement**.
- Les données de comptes (noms, identifiants Keycloak) ne passent **jamais** dans la diffusion `state` commune. Seuls les couples `{ accountId, volunteerId }` y figurent.
- Un bénévole a au plus un compte, un compte au plus un bénévole. Supprimer un bénévole défait son lien. Un reset de Crew efface les liens.
- Nom normalisé = espaces de bord retirés, espaces internes réduits à un, minuscules, accents retirés (NFD, diacritiques supprimés).
- Secrets : le secret du client technique vient de l'environnement (`KEYCLOAK_ADMIN_CLIENT_SECRET`). Seule la valeur de dev figure dans le realm importé, avec un commentaire « dev only » dans la doc.
- WCAG 2.2 AA, deux thèmes ; axe sans violation sur chaque nouvel écran.

## Review Focus

1. **Keycloak injoignable ou compte technique mal configuré.** La page Admin affiche une erreur lisible (« Impossible de charger les comptes. ») avec « Réessayer », sans planter ni boucler. Les routes répondent 502, ou 503 si le secret est absent. Tests : Task 5 (route 502/503), Task 7 (état d'erreur).
2. **Deux bénévoles portent le même nom que le compte.** Aucun n'est présélectionné ; l'admin choisit. Test : Task 1 (`suggestVolunteerForAccount` → `null`).
3. **L'accès staff est donné, mais le lien échoue** (refus serveur, coupure). Le compte apparaît ensuite dans « Comptes » comme « Non relié », avec « Relier… ». Rien n'est perdu ni dupliqué. Test : Task 7.
4. **Un staff (ou un jeton expiré) appelle les routes admin.** Réponse 403 (ou 401), et Keycloak n'est jamais appelé. Test : Task 5.
5. **Plus de 100 comptes dans le realm.** Tous sont listés (pagination). Test : Task 4.

---

### Task 1: Domaine — nom normalisé et suggestion de bénévole

**Files:**
- Create: `src/crew/domain/accounts/normalizeName.ts`, `src/crew/domain/accounts/suggestVolunteer.ts`, `src/crew/domain/accounts/AccountLink.ts`, tests à côté (`*.test.ts`)

**Interfaces:**
- Produces:
  - `normalizeName(raw: string): string`
  - `interface AccountLink { accountId: string; volunteerId: VolunteerId }`
  - `suggestVolunteerForAccount(accountName: string, volunteers: readonly { id: VolunteerId; name: string }[], links: readonly AccountLink[]): VolunteerId | null` : renvoie le bénévole **non lié** dont le nom normalisé est égal ; `null` si aucun ou plusieurs.
  - `linkedVolunteerId(links: readonly AccountLink[], accountId: string): VolunteerId | null`.

- [ ] **Step 1: Tests**
  - `normalizeName('  Léa   MARTIN ') === 'lea martin'`, `normalizeName('Zoé') === normalizeName('zoe')`.
  - `suggestVolunteerForAccount` :
    - `'Léa Martin'` avec `[{id:'v1', name:'lea martin'}]` → `'v1'` ;
    - même cas avec `v1` déjà lié dans `links` → `null` ;
    - deux bénévoles `'Léa'` → `null` ;
    - aucun → `null`.
  - `linkedVolunteerId` : trouvé → id, absent → `null`.
- [ ] **Step 2:** `npm test -- src/crew/domain/accounts` → FAIL (modules absents).
- [ ] **Step 3:** Implémenter (fonctions pures, aucune dépendance technique).
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** `git commit -m "feat(crew): normalized names and volunteer suggestion for accounts"`

### Task 2: Commandes `LinkAccount` / `UnlinkAccount`, événements et projection

**Files:**
- Modify: `src/crew/domain/events.ts`, `src/server/crew/CrewCommandHandler.ts` (+ test), `src/server/crew/CrewProjection.ts` (+ test), `src/server/auth/domain/permissions.ts` (+ test)
- Create: `src/crew/application/usecases/LinkAccount.ts`, `UnlinkAccount.ts` (+ tests)

**Interfaces:**
- Consumes: Task 1 (`AccountLink`, `VolunteerName` existant).
- Commande `LinkAccount`, payload `{ accountId: string; accountName: string; volunteerId?: VolunteerId }` :
  - avec `volunteerId` : le bénévole doit exister et ne pas être lié à **un autre** compte (sinon `ValidationError`) ;
  - sans `volunteerId` : crée un bénévole nommé `accountName` (règles de `VolunteerName`) ;
  - si le compte était déjà lié à un autre bénévole, le lien est **déplacé**.
- Événement `AccountLinked`, `payload: { accountId, volunteerId, newVolunteer?: { id, name } }`. `newVolunteer` est présent seulement si un bénévole a été créé : création et lien sont atomiques, en un seul événement.
- Commande `UnlinkAccount { accountId }` → événement `AccountUnlinked { accountId }` (`ValidationError` si le compte n'est pas lié).
- Projection : `CrewState.accountLinks: AccountLink[]` (vide par défaut, pour les anciens journaux).
  - `AccountLinked` ajoute `newVolunteer` aux bénévoles s'il est présent, retire tout lien existant de ce compte, puis ajoute `{ accountId, volunteerId }`.
  - `AccountUnlinked` retire le lien.
  - `VolunteerDeleted` retire le lien de ce bénévole.
- `PERMISSIONS.crew.LinkAccount = ADMIN`, `PERMISSIONS.crew.UnlinkAccount = ADMIN`. Le test de couverture existant, qui lit les `case`, doit rester vert.

- [ ] **Step 1: Tests**
  - Cas d'usage :
    - lien vers un bénévole existant → `AccountLinked` sans `newVolunteer` ;
    - sans `volunteerId` → `newVolunteer.name === 'Léa Martin'` et `volunteerId === newVolunteer.id` ;
    - bénévole lié à un autre compte → `ValidationError` ;
    - bénévole inconnu → erreur ;
    - `accountName` vide sans `volunteerId` → `ValidationError`.
  - Projection :
    - rejouer `VolunteerCreated` puis `AccountLinked` → `accountLinks` vaut `[{accountId:'kc-1', volunteerId:'v1'}]` ;
    - `AccountLinked` avec `newVolunteer` → le bénévole apparaît dans `volunteers` ;
    - un second `AccountLinked` pour `kc-1` vers `v2` → un seul lien, vers `v2` ;
    - `VolunteerDeleted v1` → lien retiré ;
    - `AccountUnlinked` → retiré ;
    - un journal sans aucun événement de lien → `accountLinks: []`.
  - Handler : `LinkAccount` et `UnlinkAccount` passent par le handler (test d'intégration comme `CrewIntegration.test.ts`).
  - Permissions : `canExecute('staff','crew','LinkAccount') === false` et `canExecute('admin','crew','LinkAccount') === true`.
- [ ] **Step 2:** `npm run test:server` et `npm test -- src/crew` → FAIL.
- [ ] **Step 3:** Implémenter.
- [ ] **Step 4:** PASS (toutes suites).
- [ ] **Step 5:** `git commit -m "feat(crew): link accounts to volunteers (event-sourced)"`

### Task 3: Keycloak de dev — inscription libre et compte technique

**Files:**
- Modify: `keycloak/realm-ludinator.json`, `keycloak/realm.test.ts`, `src/server/auth/authConfig.ts` (+ test), `AGENTS.md` (section « Identification (Keycloak) »), `README.md` si les variables y sont listées

**Interfaces:**
- Realm :
  - `"registrationAllowed": true` ;
  - nouveau client `ludinator-admin` : `publicClient: false`, `serviceAccountsEnabled: true`, `standardFlowEnabled: false`, `directAccessGrantsEnabled: false`, `"secret": "ludinator-admin-dev-secret"` ;
  - utilisateur `service-account-ludinator-admin` (`serviceAccountClientId: "ludinator-admin"`) avec `clientRoles: { "realm-management": ["view-realm", "view-users", "manage-users"] }`.
- `AuthConfig` gagne `admin: { clientId: string; clientSecret: string } | null`, lu depuis `KEYCLOAK_ADMIN_CLIENT_ID` (défaut `ludinator-admin`) et `KEYCLOAK_ADMIN_CLIENT_SECRET` (aucun défaut : `admin: null` si absent ou vide). `publicAuthConfig` ne l'expose **pas**.

- [ ] **Step 1: Tests**
  - `realm.test.ts` :
    - `registrationAllowed === true` ;
    - le client `ludinator-admin` est confidentiel, avec compte de service ;
    - le compte de service a exactement `view-realm`, `view-users` et `manage-users` ;
    - `ludinator-web` est inchangé.
  - `authConfig.test.ts` :
    - secret absent → `admin === null` ;
    - présent → `{ clientId: 'ludinator-admin', clientSecret: 's' }` ;
    - `publicAuthConfig` ne contient ni `admin` ni le secret (`JSON.stringify` ne contient pas `'s3cr3t'`).
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. Documenter dans AGENTS.md : inscription ouverte, client technique, variables `KEYCLOAK_ADMIN_CLIENT_ID` / `KEYCLOAK_ADMIN_CLIENT_SECRET`, le secret de dev (« dev only »), et `make keycloak` à relancer avec `docker compose down -v` pour réimporter le realm. **Step 4:** PASS.
- [ ] **Step 5:** `git commit -m "chore(auth): open registration and add the admin service account"`

### Task 4: Port `UserDirectory` et adaptateur Keycloak

**Files:**
- Create: `src/server/accounts/ports/UserDirectory.ts`, `src/server/accounts/adapters/KeycloakUserDirectory.ts` (+ test), `src/server/accounts/adapters/FakeUserDirectory.ts` (tests seulement)

**Interfaces:**
- Consumes: Task 3 (`AuthConfig.admin`), `Role` (`src/shared/auth/role.ts`).
- `interface DirectoryAccount { id: string; name: string; username: string; role: Role | null }`. `name` = `firstName lastName` s'ils sont présents, sinon `username`. `role` = `admin` si l'utilisateur a le rôle realm `admin`, sinon `staff` s'il a `staff`, sinon `null`.
- `interface UserDirectory { listAccounts(): Promise<DirectoryAccount[]>; grantStaff(accountId: string): Promise<void> }`.
- `class KeycloakUserDirectory implements UserDirectory`, `constructor(opts: { url: string; realm: string; clientId: string; clientSecret: string; fetch?: typeof fetch; now?: () => number })`. Appels REST :
  - jeton : `POST {url}/realms/{realm}/protocol/openid-connect/token`, `grant_type=client_credentials`, mis en cache jusqu'à `expires_in − 30 s` ;
  - comptes : `GET {url}/admin/realms/{realm}/users?briefRepresentation=true&first={n}&max=100`, en boucle tant qu'une page pleine revient ;
  - rôles : `GET {url}/admin/realms/{realm}/roles/admin/users?first&max=100` et `.../roles/staff/users`, paginés de la même façon (2 listes, pas un appel par utilisateur) ;
  - donner staff : `GET .../roles/staff` (représentation du rôle), puis `POST .../users/{id}/role-mappings/realm` avec `[role]`.
  - Le `realm` et l'`id` sont encodés avec `encodeURIComponent`. Toute réponse non 2xx lève `DirectoryUnavailableError` (exportée) ; un 404 sur l'utilisateur lève `UnknownAccountError`. Les journaux ne contiennent jamais le secret ni le jeton.

- [ ] **Step 1: Tests** (faux `fetch` qui enregistre les requêtes) :
  - le jeton est demandé une fois pour deux appels successifs, puis redemandé après expiration (`now` avancé) ;
  - 150 utilisateurs répartis sur 2 pages → 150 comptes ;
  - rôles : un admin a aussi `staff` → `role: 'admin'` ; un compte sans rôle → `null` ;
  - nom `Léa Martin` à partir de `firstName`/`lastName`, sinon `username` ;
  - `grantStaff('a/b')` → URL avec `a%2Fb`, corps égal à la représentation du rôle ;
  - 500 → `DirectoryUnavailableError` ; 404 sur `role-mappings` → `UnknownAccountError` ;
  - `FakeUserDirectory` : `grantStaff` passe le rôle à `staff`, puis `listAccounts` le reflète.
- [ ] **Step 2:** `npm run test:server` → FAIL. **Step 3:** Implémenter. **Step 4:** PASS.
- [ ] **Step 5:** `git commit -m "feat(accounts): Keycloak user directory behind a port"`

### Task 5: Routes HTTP admin des comptes

**Files:**
- Create: `src/server/accounts/accountsRoutes.ts` (+ test)
- Modify: `src/server/server.ts`, `vite.config.ts` (proxy `'/admin/accounts': 'http://localhost:3000'`)

**Interfaces:**
- Consumes: Task 4, `TokenVerifier`, `identityFromClaims`.
- `createAccountsRoutes(deps: { verifier: TokenVerifier; directory: UserDirectory | null; now?: () => number }): (req: Request) => Promise<Response | null>`. Renvoie `null` si l'URL n'est pas une des siennes.
  - Routes :
    - `GET /admin/accounts` → 200 `{ accounts: DirectoryAccount[] }` ;
    - `POST /admin/accounts/{id}/staff` → 204.
  - Contrôles, dans cet ordre :
    1. `Authorization: Bearer <jeton>` absent, invalide ou expiré → 401 ;
    2. rôle ≠ admin → 403 ;
    3. `directory === null` → 503 `{ error: 'unavailable' }` ;
    4. `DirectoryUnavailableError` → 502 `{ error: 'directory' }` ;
    5. `UnknownAccountError` → 404.
  - Toujours `Cache-Control: no-store`. Méthode non prévue → 405.
- `server.ts` : `directory` est construit seulement si `authConfig.admin` existe. La route est essayée avant les fichiers statiques.

- [ ] **Step 1: Tests**
  - sans en-tête → 401 et le faux annuaire n'est pas appelé ;
  - jeton staff → 403 et annuaire non appelé ;
  - jeton admin → 200 avec la liste ;
  - POST → 204, le faux reflète `staff` ;
  - `directory: null` → 503 ;
  - annuaire qui lève `DirectoryUnavailableError` → 502 ;
  - `UnknownAccountError` → 404 ;
  - `DELETE` → 405 ;
  - `/admin.html` → `null` ;
  - l'en-tête `Cache-Control` vaut `no-store`.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. **Step 4:** PASS. Avec le serveur Bun lancé, `curl -i localhost:3000/admin/accounts` répond 401.
- [ ] **Step 5:** `git commit -m "feat(accounts): admin-only HTTP routes for Keycloak accounts"`

### Task 6: Client — port `AccountsApi` et liste déroulante du design system

**Files:**
- Create: `src/admin/ports/AccountsApi.ts`, `src/admin/adapters/HttpAccountsApi.ts` (+ test)
- Modify: `src/design-system/components/field.css`, `docs/design-system.md` (section Champ), catalogue `design-system.html` (+ test du catalogue)

**Interfaces:**
- `interface Account { id: string; name: string; username: string; role: Role | null }`
- `interface AccountsApi { list(): Promise<Account[]>; grantStaff(accountId: string): Promise<void> }`
- `class HttpAccountsApi implements AccountsApi`, `constructor(getToken: () => Promise<string>, fetchFn: typeof fetch = fetch)` : en-tête `Authorization: Bearer …`. Réponse non 2xx → `AccountsApiError` avec `status`.
- Design system : `select.ds-field__input` reçoit le même rendu que l'input (bordure, hauteur ≥ 44 px, focus visible, deux thèmes), avec une flèche dessinée en CSS par jetons. Pas de nouvelle couleur, donc pas de paire de contraste.

- [ ] **Step 1: Tests**
  - `list()` envoie `GET /admin/accounts` avec le Bearer et renvoie `accounts` ;
  - `grantStaff('a/b')` envoie `POST /admin/accounts/a%2Fb/staff` ;
  - 502 → `AccountsApiError` avec `status === 502` ;
  - catalogue : une section « Liste déroulante » avec un `<select class="ds-field__input">` étiqueté, axe sans violation, garde-fous verts.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. **Step 4:** PASS.
- [ ] **Step 5:** `git commit -m "feat(admin): accounts API client and design-system select"`

### Task 7: Page Admin — « Comptes en attente » et « Comptes »

**Files:**
- Create: `src/admin/ui/AdminAccounts.ts` (+ test)
- Modify: `src/admin/admin.ts` (crée `HttpAccountsApi(session.getToken)`, s'abonne à `ws.onState('crew', …)`, pose `api`, `ws` et l'état Crew sur `<admin-accounts>`), `src/admin/ui/AdminPanel.ts` (insère `<admin-accounts>` sous le titre, admin seulement), `src/shell/adapters/ui/AppShell.ts` (+ test : notice `no-role` gagne l'action « Réessayer », qui recharge la page, avant « Se déconnecter »)

**Interfaces:**
- Consumes: Tasks 1, 2, 6 ; `WsClient.send`, `WsClient.onState` ; `ds-toaster`, `.ds-list`, `.ds-field`, `.ds-button`, `.ds-notice`, `ds-status`.
- `<admin-accounts>`, propriétés `api: AccountsApi`, `ws: Pick<WsClient,'send'>`, `crew: { volunteers: {id,name}[]; accountLinks: AccountLink[] }`. Il recalcule son rendu quand `crew` change et charge la liste au montage.
- **Comptes en attente** (`h2`), les comptes avec `role === null` :
  - une ligne par compte : nom (titre), `username` (meta) ;
  - une liste déroulante « Bénévole pour <nom> », avec les options :
    - « Créer « <nom> » » (valeur vide) ;
    - les bénévoles non liés, par ordre alphabétique.

    Valeur initiale : `suggestVolunteerForAccount(...)`, sinon « Créer… ».
  - un bouton primaire « Donner l'accès staff ».
  - Au clic :
    1. `api.grantStaff(id)` ;
    2. puis `ws.send('crew','LinkAccount',{ accountId, accountName: name, volunteerId? })` ;
    3. toast « Accès staff donné à <nom> » ;
    4. rechargement de la liste.
  - Échec de `grantStaff` : toast « Impossible de donner l'accès à <nom>. » ; aucun envoi.
  - Échec du lien : toast « Accès donné, mais le lien au bénévole a échoué. » ; le compte apparaîtra « Non relié » dans « Comptes ».
  - Liste vide : texte « Aucun compte en attente. »
- **Comptes** (`h2`), les comptes avec un rôle :
  - nom, `ds-status` avec `ROLE_LABELS[role]`, bénévole lié (« Relié à <bénévole> » ou « Non relié ») ;
  - actions : « Relier… » (ouvre en place la même liste déroulante, avec « Confirmer » / « Annuler »), et « Délier » (`UnlinkAccount`, toast « Lien retiré » avec action « Annuler », qui renvoie `LinkAccount` vers l'ancien bénévole).
- **Erreur de chargement** : `ds-notice--danger` titre « Impossible de charger les comptes. », action « Réessayer » ; 503 → texte « Le compte technique Keycloak n'est pas configuré. »
- Les boutons sont désactivés (`aria-disabled`) pendant un envoi. Le focus revient sur la ligne suivante après validation.

- [ ] **Step 1: Tests** (faux `AccountsApi`, faux `ws`) :
  - un compte en attente `Léa Martin`, avec un bénévole `lea martin` non lié → présélectionné ; clic → `grantStaff('kc-1')` puis `send('crew','LinkAccount',{accountId:'kc-1', accountName:'Léa Martin', volunteerId:'v1'})` ; toast exact ;
  - aucun homonyme → « Créer « Léa Martin » » sélectionné, et l'envoi n'a pas de `volunteerId` ;
  - deux homonymes → « Créer… » sélectionné ;
  - un bénévole déjà lié n'est pas dans les options ;
  - `grantStaff` rejette → toast d'échec, aucun `send` ;
  - `send` rejette → toast « Accès donné, mais le lien au bénévole a échoué. » ;
  - section « Comptes » : « Non relié » ; « Délier » → `UnlinkAccount` ; l'action « Annuler » du toast → `LinkAccount` vers l'ancien bénévole ;
  - erreur 502 → notice + « Réessayer » relance `list()` ; 503 → texte du compte technique ;
  - axe sans violation, aucun attribut `style` ;
  - shell : notice `no-role` avec un bouton « Réessayer ».
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. **Step 4:** PASS ; toutes suites, type-check, build.
- [ ] **Step 5:** `git commit -m "feat(admin): validate pending accounts and link them to volunteers"`

### Task 8: CHECKPOINT — démo et relecture de branche

- [ ] **Step 1:**
  - `docker compose down -v && make keycloak` (realm réimporté) et `make dev`, avec `KEYCLOAK_ADMIN_CLIENT_SECRET=ludinator-admin-dev-secret`.
  - Scénario de démo :
    1. créer un compte « Léa Martin » via « S'inscrire » → écran « Accès en attente » ;
    2. en admin, créer le bénévole « lea martin » dans Crew ;
    3. dans Admin, voir Léa présélectionnée → « Donner l'accès staff » ;
    4. côté Léa, « Réessayer » → entrée dans l'app en staff ;
    5. créer un second compte sans homonyme → bénévole créé automatiquement ;
    6. « Délier » puis « Annuler ».
- [ ] **Step 2:** S'arrêter : montrer la démo à l'utilisatrice et attendre sa validation, puis lancer la relecture finale de branche (multi-angles), la vague de corrections unique et la note des points différés.
