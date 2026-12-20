# Page de connexion Keycloak (thème, Google, passkeys) — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** une page de connexion Keycloak aux couleurs du design system, en français, avec « Continuer avec Google », création de compte e-mail, passkeys facultatives, secret Google dans le coffre Keycloak — tout en dev sur `localhost`.

**Architecture:** tout se passe dans Keycloak, de façon déclarative : `keycloak/realm-ludinator.json` (realm), `docker-compose.yml` (image 26.4, thème monté, coffre de fichiers), un thème FreeMarker `keycloak/themes/ludinator/login/` dont le CSS est produit depuis le design system. Côté app, un seul ajout : « Ajouter une passkey » dans « Moi » (port `AuthSession`).

**Tech Stack:** Keycloak 26.4 (thèmes FreeMarker, IdP Google, WebAuthn Passwordless / passkeys, vault `file`), Docker Compose, Vitest (tests de lecture de fichiers), TypeScript, composants natifs.

**Spec:** `docs/superpowers/specs/2026-12-20-login-keycloak-design.md` (validée le 2026-12-21). Lire la spec avant chaque tâche.

## Global Constraints

- Image : `quay.io/keycloak/keycloak:26.4`.
- Realm `ludinator` en français : `internationalizationEnabled: true`, `defaultLocale: "fr"`, `supportedLocales: ["fr"]`, `loginTheme: "ludinator"`.
- Textes : français, tutoiement, inclusif (« ·e »), ponctuation française ; tous dans `keycloak/themes/ludinator/login/messages/messages_fr.properties`.
- Design system : jetons seulement (aucune couleur, espacement, `z-index` en dur), aucun attribut `style`, cibles ≥ 44 px, thème contrasté via `prefers-contrast: more`.
- Secret Google : uniquement `"clientSecret": "${vault.google-client-secret}"` dans le realm ; fichier `secrets/ludinator_google-client-secret` (ignoré par git) ; Keycloak lancé avec `--vault=file --vault-dir=/run/secrets`. Identifiant : `"clientId": "${GOOGLE_CLIENT_ID}"`, variable dans `.env.keycloak` (ignoré par git).
- Ne jamais modifier `docker-compose.override.yml`, `VIBE.md`, `ludinator.db`. Realm de dev uniquement (« dev only — never import this realm in production » reste).
- Le client `ludinator-web` reste public PKCE sans direct grants ; aucun mot de passe ne transite par l'app.
- Après tout changement du realm : `docker compose down -v` puis `make keycloak` (avec `KEYCLOAK_PORT=18080` chez l'utilisatrice).
- TDD strict ; `npm test` (pas `npx vitest`), `npm run test:server`, `npm run type-check`, `npm run build` verts à la fin de chaque tâche.

## Review Focus

1. **Keycloak démarre sans les fichiers de secrets** (quelqu'un qui n'a pas configuré Google) : `make keycloak` crée `secrets/ludinator_google-client-secret` vide et `.env.keycloak` depuis l'exemple ; le conteneur démarre, la connexion par mot de passe marche (Task 3).
2. **La passkey du login n'est pas cassée par nos gabarits** : la réécriture de `login.ftl` garde les blocs passkey (interface conditionnelle + bouton) du gabarit 26.4 d'origine (Task 2, test « garde les blocs passkey »).
3. **Une clé de message manquante** affiche la clé brute en anglais : chaque `msg("…")` des gabarits existe dans `messages_fr.properties` (Task 2).
4. **Bouton « Ajouter une passkey » hors ligne** : `aria-disabled="true"`, sans effet, comme les autres actions en ligne ; ne pas rediriger vers Keycloak injoignable (Task 5).
5. **Le CSS du thème diverge du design system** après un changement de jetons : le CSS généré est comparé à la sortie du générateur (Task 2).

---

### Task 1: Keycloak 26.4, realm en français, création de compte par e-mail

**Files:**
- Modify: `docker-compose.yml` (image)
- Modify: `keycloak/realm-ludinator.json`
- Test: `keycloak/realm.test.ts`
- Modify: `AGENTS.md` (section Identification : version 26.4)

**Interfaces:**
- Produces: realm avec `internationalizationEnabled`, `defaultLocale`, `supportedLocales`, `registrationEmailAsUsername: true`, `loginWithEmailAllowed: true`, `duplicateEmailsAllowed: false` ; utilisés par les tâches 2–4.

- [ ] **Step 1: Write the failing tests** dans `keycloak/realm.test.ts` :
  - `it('speaks French only')` : `internationalizationEnabled === true`, `defaultLocale === 'fr'`, `supportedLocales` égal à `['fr']`.
  - `it('uses the e-mail as the username of new accounts, and keeps logging in by username')` : `registrationEmailAsUsername === true`, `loginWithEmailAllowed === true`, `duplicateEmailsAllowed === false` ; les comptes `admin`, `staff`, `visiteur` gardent leur `username`.
  - Mettre à jour `imports the realm read-only into Keycloak` : `quay.io/keycloak/keycloak:26.4`.
- [ ] **Step 2: Run** `npm test -- keycloak/realm.test.ts` → FAIL sur ces 3 tests.
- [ ] **Step 3: Implement** : image 26.4 dans `docker-compose.yml` ; champs ci-dessus dans le realm (étendre l'interface `Realm` du test).
- [ ] **Step 4: Run** `npm test -- keycloak/realm.test.ts` → PASS. Puis `docker compose down -v && KEYCLOAK_PORT=18080 make keycloak`, attendre `curl -s -o /dev/null -w '%{http_code}' http://localhost:18080/realms/ludinator` = `200`, et vérifier qu'une connexion `staff`/`staff` à l'app marche toujours (`make dev`, puis arrêter).
- [ ] **Step 5: Commit** `feat(keycloak): Keycloak 26.4, French realm, e-mail as username for sign-ups`.

### Task 2: Thème `ludinator` (gabarits, textes, CSS du design system) et ses gardes

**Files:**
- Create: `keycloak/themes/ludinator/login/theme.properties`
- Create: `keycloak/themes/ludinator/login/*.ftl` (gabarits réécrits, voir Step 1)
- Create: `keycloak/themes/ludinator/login/messages/messages_fr.properties`
- Create: `keycloak/themes/ludinator/login/resources/css/login.css` (mise en page, jetons seulement)
- Create (généré, commité) : `keycloak/themes/ludinator/login/resources/css/ds.css`
- Create: `scripts/build-keycloak-theme.ts` ; Modify: `package.json` (script `"keycloak-theme": "bun run scripts/build-keycloak-theme.ts"`, appelé aussi à la fin de `"tokens"`)
- Create: `src/design-system/keycloakTheme.ts` (fonction pure `keycloakThemeCss(): string`) ; Test: `src/design-system/keycloakTheme.test.ts`
- Test: `keycloak/theme.test.ts`
- Modify: `src/design-system/tokensOnly.test.ts` (ajouter `keycloak/themes/ludinator/login/resources/css/login.css` à `GUARDED`)
- Modify: `docker-compose.yml` (volume `./keycloak/themes:/opt/keycloak/themes:ro`), `keycloak/realm-ludinator.json` (`loginTheme: "ludinator"`)

**Interfaces:**
- Consumes: realm Task 1.
- Produces: `keycloakThemeCss(): string` = `tokens.generated.css` + `base.css` + `components/{button,field,notice,page}.css` concaténés (dans cet ordre, chaque bloc précédé d'un commentaire `/* source: <chemin> */`) ; thème `ludinator` avec parent `keycloak.v2` ou `base` (choix du constructeur, noté dans le commit) et `styles=css/ds.css css/login.css`.

- [ ] **Step 1: Récupérer les gabarits d'origine 26.4** pour partir d'eux (ne pas les écrire de mémoire) : `docker run --rm --entrypoint sh quay.io/keycloak/keycloak:26.4 -c 'cd /tmp && unzip -q /opt/keycloak/lib/lib/main/org.keycloak.keycloak-themes-*.jar "theme/keycloak.v2/login/*" "theme/base/login/*" && tar c theme' | tar x -C /tmp/kc-themes`. Pages à réécrire (spec « Pages et parcours ») : connexion (`login.ftl`, et `login-username.ftl` s'il sert), création de compte (`register.ftl`), revue de profil au premier passage Google (`idp-review-user-profile.ftl` / `login-update-profile.ftl`), compte existant (`login-idp-link-confirm.ftl`, `login-idp-link-email.ftl`), ajouter une passkey (`webauthn-register.ftl`), passkey (`webauthn-authenticate.ftl`), erreurs (`error.ftl`, `info.ftl`), mise en page commune (`template.ftl`). Les pages non listées gardent le gabarit parent.
- [ ] **Step 2: Write the failing tests**
  - `src/design-system/keycloakTheme.test.ts` : `it('concatenates tokens, base and the button, field, notice and page bricks, in that order')` (ordre des commentaires `source:`) ; `it('the committed ds.css is the generator output')` : `readFileSync('keycloak/themes/ludinator/login/resources/css/ds.css') === keycloakThemeCss()`.
  - `keycloak/theme.test.ts` :
    - `it('declares the theme with our stylesheets and French only')` (`theme.properties` : `parent=`, `styles=css/ds.css css/login.css`, `locales=fr`) ;
    - `it('has no style attribute in any template')` ;
    - `it('every msg key used by a template exists in messages_fr.properties')` (regex `msg\("([\w.-]+)"\)` et `msg\('…'\)`, clés héritées du parent comprises si utilisées : elles doivent être redéfinies en français) ;
    - `it('login shows « Continuer avec Google » before the e-mail form')` (dans `login.ftl`, la boucle des fournisseurs `social.providers` apparaît avant `<form id="kc-form-login"`) ;
    - `it('login keeps the passkey blocks of the original template')` (les identifiants/variables passkey présents dans le `login.ftl` 26.4 d'origine — à relever au Step 1 et écrire en dur dans le test, par exemple `enableWebAuthnConditionalUI` et le script passkeys — sont encore là) ;
    - `it('the French texts pin the spec copy')` : `messages_fr.properties` contient exactement « Continuer avec Google », « Se connecter », « Se connecter avec une passkey », « Créer un compte », « E-mail ou identifiant », « Mot de passe », « Prénom », « Nom », « Se connecter avec Face ID ou ton empreinte la prochaine fois ? », « Ajouter une passkey », « Plus tard » ;
    - realm : `loginTheme === 'ludinator'` ; compose : volume du thème en `:ro`.
- [ ] **Step 3: Run** `npm test -- keycloak src/design-system/keycloakTheme.test.ts` → FAIL.
- [ ] **Step 4: Implement** : `keycloakThemeCss` ; `scripts/build-keycloak-theme.ts` écrit `ds.css` ; gabarits HTML simples avec les classes `.ds-page`, `.ds-button ds-button--primary|secondary ds-button--block`, `.ds-field`, `.ds-field__label`, `.ds-field__input`, `.ds-field__error`, `.ds-notice ds-notice--danger|info` ; `login.css` pour la mise en page seulement (colonne centrée, séparateur « ou », largeur max), jetons seulement, `@media (prefers-contrast: more)` qui applique les jetons du thème contrasté de la même façon que `tokens.generated.css` le fait pour l'app (reprendre son sélecteur de thème contrasté) ; `messages_fr.properties` en UTF-8. Croquis de la page : spec « Pages et parcours ».
- [ ] **Step 5: Run** `npm run keycloak-theme && npm test -- keycloak src/design-system` → PASS. Puis `docker compose down -v && KEYCLOAK_PORT=18080 make keycloak`, ouvrir l'app : la page de connexion est en français, aux couleurs du design system ; `curl -s http://localhost:18080/realms/ludinator/protocol/openid-connect/auth?client_id=ludinator-web\&response_type=code\&redirect_uri=http://localhost:5173/\&scope=openid | grep -c "ds-button"` ≥ 1.
- [ ] **Step 6: Commit** `feat(keycloak): Ludinator login theme from the design system`.

### Task 3: Google via Keycloak, secret dans le coffre

**Files:**
- Modify: `keycloak/realm-ludinator.json` (`identityProviders`)
- Modify: `docker-compose.yml` (`command` avec `--vault=file --vault-dir=/run/secrets`, `secrets:`, `env_file` facultatif)
- Modify: `Makefile` (cible `keycloak`)
- Create: `.env.keycloak.example`, `secrets/README.md`
- Modify: `.gitignore`
- Test: `keycloak/realm.test.ts`, `keycloak/secrets.test.ts`

**Interfaces:**
- Consumes: thème Task 2 (le bouton Google est rendu par la boucle `social.providers`).
- Produces: fournisseur `alias: "google"`.

- [ ] **Step 1: Write the failing tests**
  - `realm.test.ts` : `it('declares Google with the client id from the environment and the secret from the vault')` : un `identityProviders` `{ alias: 'google', providerId: 'google', enabled: true, trustEmail: true }`, `config.clientId === '${GOOGLE_CLIENT_ID}'`, `config.clientSecret === '${vault.google-client-secret}'`, `firstBrokerLoginFlowAlias` absent ou `'first broker login'` (flux par défaut) ; `it('no Google secret value anywhere in the realm')` : le texte du realm ne matche pas `/GOCSPX-/` et toute valeur `clientSecret` d'IdP commence par `${vault.`.
  - `keycloak/secrets.test.ts` : compose contient `--vault=file`, `--vault-dir=/run/secrets`, un secret `file: ./secrets/ludinator_google-client-secret`, `env_file` avec `path: .env.keycloak` et `required: false` ; `.gitignore` ignore `.env.keycloak` et `secrets/*` mais pas `secrets/README.md` (lignes `secrets/*` et `!secrets/README.md`) ; `.env.keycloak.example` contient `GOOGLE_CLIENT_ID=` sans valeur ; le Makefile, cible `keycloak`, crée `secrets/ludinator_google-client-secret` (vide, `chmod 600`) et `.env.keycloak` (copie de l'exemple) s'ils manquent, avant `docker compose up -d keycloak`.
- [ ] **Step 2: Run** `npm test -- keycloak` → FAIL.
- [ ] **Step 3: Implement** ce qui est décrit. Si la substitution `${GOOGLE_CLIENT_ID}` à l'import ne marche pas en 26.4 (vérifier dans les logs et la console après import), passer l'identifiant par le coffre aussi (`${vault.google-client-id}`, fichier `secrets/ludinator_google-client-id`) et adapter tests et README. `secrets/README.md` : pas-à-pas Google Cloud (client OAuth « Application Web », URI de redirection `http://localhost:${KEYCLOAK_PORT}/realms/ludinator/broker/google/endpoint`), où mettre l'identifiant et le secret, droits `600`, `docker compose down -v` après changement d'identifiant ; le secret se change sans réimport.
- [ ] **Step 4: Run** `npm test -- keycloak` → PASS. Puis sans aucun fichier de secret : `rm -f .env.keycloak secrets/ludinator_google-client-secret && docker compose down -v && KEYCLOAK_PORT=18080 make keycloak` → realm à 200, connexion `staff`/`staff` OK (Review Focus 1). `git status --short` ne montre ni `.env.keycloak` ni le fichier de secret.
- [ ] **Step 5: Commit** `feat(keycloak): Google sign-in with the client secret in Keycloak's file vault`.

### Task 4: Passkeys dans le realm et proposition après la première connexion

**Files:**
- Modify: `keycloak/realm-ludinator.json` (politique WebAuthn Passwordless, flux navigateur, action requise)
- Modify: `keycloak/themes/ludinator/login/webauthn-register.ftl` et messages (proposition « Plus tard »)
- Test: `keycloak/realm.test.ts`, `keycloak/theme.test.ts`

**Interfaces:**
- Produces: action requise `webauthn-register-passwordless` activée (utilisée par Task 5 via `kc.login({ action })`).

- [ ] **Step 1: Write the failing tests** (`realm.test.ts`) : `it('enables passkeys in the WebAuthn Passwordless policy')` : `webAuthnPolicyPasswordlessRpEntityName === 'Ludinator'`, `webAuthnPolicyPasswordlessUserVerificationRequirement === 'required'`, et le réglage « Enable Passkeys » de 26.4 (nom exact du champ à relever en exportant un realm après l'avoir activé dans la console : `docker exec … /opt/keycloak/bin/kc.sh export --realm ludinator --file /tmp/r.json`) vaut `true` ; `it('the passwordless registration required action is enabled')`. Dans `theme.test.ts` : `webauthn-register.ftl` propose « Ajouter une passkey » et « Plus tard ».
- [ ] **Step 2: Run** `npm test -- keycloak` → FAIL.
- [ ] **Step 3: Implement.** Proposition après la première connexion, **sans jamais bloquer** et sans redemander après « Plus tard » : trouver le mécanisme 26.4 (étape conditionnelle du flux navigateur, ou action requise que l'utilisateur peut sauter). **Si aucun mécanisme non bloquant n'existe sans extension Java : ne pas proposer automatiquement, s'arrêter et le signaler au contrôleur** (la passkey reste ajoutable depuis « Moi », Task 5, et utilisable sur la page de connexion).
- [ ] **Step 4: Run** `npm test -- keycloak` → PASS ; `docker compose down -v && KEYCLOAK_PORT=18080 make keycloak`, créer un compte, ajouter une passkey (Chrome : DevTools › WebAuthn › authentificateur virtuel), se déconnecter, se reconnecter avec la passkey.
- [ ] **Step 5: Commit** `feat(keycloak): passkeys, offered after the first sign-in`.

### Task 5: « Ajouter une passkey » dans « Moi »

**Files:**
- Modify: `src/auth/ports/AuthSession.ts`, `src/auth/adapters/KeycloakAuthSession.ts`, `src/auth/adapters/FakeAuthSession.ts`
- Modify: `src/shell/adapters/ui/AppShell.ts`, `src/shell/bootstrap.ts`
- Test: `src/auth/adapters/KeycloakAuthSession.test.ts`, `src/shell/adapters/ui/AppShell.test.ts`, `src/shell/bootstrap.test.ts`

**Interfaces:**
- Consumes: action requise `webauthn-register-passwordless` (Task 4).
- Produces:
  - `AuthSession.addPasskey(): Promise<void>` (navigue vers Keycloak ; ne se résout pas en pratique) ;
  - `KeycloakLike.login(options?: { action?: string; redirectUri?: string }): Promise<void>` ;
  - `export const PASSKEY_REQUESTED = 'passkey-requested'` dans `AppShell.ts` (événement `bubbles`, `composed`) ;
  - `FakeAuthSession.addPasskeyCalls: number`.

- [ ] **Step 1: Write the failing tests**
  - `KeycloakAuthSession.test.ts` : `it('addPasskey sends the user to Keycloak to register a passkey, back to the current page')` : `kc.login` appelé avec `{ action: 'webauthn-register-passwordless', redirectUri: <location.href du test> }`.
  - `AppShell.test.ts` : `it('« Moi » offers « Ajouter une passkey » to a signed-in user; a click asks for it')` (bouton `ds-button ds-button--secondary`, événement `PASSKEY_REQUESTED`) ; `it('offline, « Ajouter une passkey » is aria-disabled and does nothing')` ; `it('a pending account (no role) is not offered a passkey')`.
  - `bootstrap.test.ts` : `it('PASSKEY_REQUESTED calls the session addPasskey')` (avec `FakeAuthSession`, `addPasskeyCalls === 1`).
- [ ] **Step 2: Run** `npm test -- src/auth src/shell` → FAIL.
- [ ] **Step 3: Implement** : bouton placé avant « Se déconnecter » dans `renderMe` ; état hors ligne pris de la même source que le badge (`ConnectionStatusSource`) ; `aria-disabled` via `src/shared/ui/guardedButton.ts` comme ailleurs ; `bootstrap.ts` relie l'événement à `session.addPasskey()` sur le chemin `ready` seulement.
- [ ] **Step 4: Run** `npm test`, `npm run type-check` → PASS ; à la main : « Moi » › « Ajouter une passkey » → page Keycloak du thème → retour sur la page d'origine.
- [ ] **Step 5: Commit** `feat(shell): « Ajouter une passkey » in « Moi »`.

### Task 6: Documentation et démo

**Files:**
- Modify: `AGENTS.md` (section Identification : 26.4, thème `ludinator` et `npm run keycloak-theme`, Google et coffre, fichiers à créer, passkeys sur `localhost` seulement, risque accepté en dev)
- Modify: `README.md` si la mise en route y est décrite

- [ ] **Step 1:** Mettre à jour la doc ; `git grep -nE 'GOCSPX-|client_secret=' -- . ':!*.example'` → aucun résultat.
- [ ] **Step 2:** Vérification complète : `npm test`, `npm run test:server`, `npm run type-check`, `npm run build`.
- [ ] **Step 3: Commit** `docs: Keycloak login page, Google, passkeys and secrets`.
- [ ] **Step 4: CHECKPOINT démo avec l'utilisatrice** (spec « Validation ») : connexion mot de passe en mode mobile ; création de compte ; Google de bout en bout (compte « en attente » dans Admin › Comptes) — nécessite que l'utilisatrice ait créé le client OAuth et rempli `.env.keycloak` et le secret ; relier un compte Google à un compte e-mail existant ; passkey proposée après la première connexion puis depuis « Moi », reconnexion avec ; thème contrasté (`prefers-contrast`). Attendre la validation.
