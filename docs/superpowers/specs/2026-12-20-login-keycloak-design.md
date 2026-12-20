# Page de connexion Ludinator : thème Keycloak, Google et passkeys (dev)

Date : 2026-12-20 · Statut : à valider par l'utilisatrice (réponses du 2026-12-21 intégrées : risque d'adresse usurpée accepté en dev ; « Ajouter une passkey » dans « Moi »)

## Intention

Les bénévoles sont des membres de l'asso. On leur présente l'app (un planning déjà en partie rempli), et ils créent leur compte à n'importe quel moment, en général sur leur téléphone. L'admin relie ensuite leur compte à un nom de bénévole, ou en crée un (Admin › Comptes, flux existant inchangé).

La connexion doit donc être simple sur téléphone et aux couleurs de Ludinator : se connecter avec Google en un appui, ou créer un compte e-mail et mot de passe, puis, en option, se reconnecter avec une passkey (Face ID / empreinte). Les identifiants Google ne doivent jamais apparaître en clair dans le dépôt.

## Objectifs

1. Une page de connexion et de création de compte Keycloak **aux couleurs du design system**, en français et en tutoiement, lisible sur téléphone.
2. **Connexion avec Google** via Keycloak (fournisseur d'identité « google »). Google en premier, en gros bouton.
3. **Passkeys en option** : proposées après la première connexion, puis utilisables sur la page de connexion (champ identifiant et bouton).
4. **Secret Google stocké de façon sûre et déclarative** : jamais dans le dépôt, ni dans `realm-ludinator.json`, ni dans les variables d'environnement du conteneur en dev.
5. Tout testable en dev sur `localhost`.

## Hors objectifs (pour cette fois)

- **Keycloak de production** (NAS Docker ou Railway, HTTPS, Postgres, realm sans comptes de dev) : étape à part, notée dans `docs/superpowers/backlog.md`. La conception des secrets ci-dessous est faite pour s'y appliquer telle quelle.
- **Le bénévole choisit lui-même son nom** : non, l'admin garde l'association (décision de l'utilisatrice).
- Autres fournisseurs (Apple, Facebook…), e-mails (vérification, mot de passe oublié : pas de serveur SMTP en dev).
- Pages du compte Keycloak (`/account`) : non personnalisées.

## Anti-objectifs (échec même si ça « marche »)

- Un secret (Google ou autre) commité, ou lisible dans `docker inspect` en dev.
- Une page qui sort du design system (couleurs, espacements en dur, `style=`), ou en anglais pour un bénévole.
- Un compte pris par quelqu'un d'autre via Google (relier automatiquement un compte Google à un compte existant sans preuve).
- Un mot de passe saisi dans l'app Ludinator (la connexion reste chez Keycloak, OIDC + PKCE).
- Un bénévole bloqué au premier passage par une étape compliquée (passkey imposée, champs inutiles).

## Contraintes

- Keycloak passe de **26.2 à 26.4** (`quay.io/keycloak/keycloak:26.4`) : les passkeys y sont officiellement prises en charge et intégrées aux formulaires de connexion (interface conditionnelle et modale, réglage « Enable Passkeys » de la politique WebAuthn Passwordless). En 26.2 ce n'était qu'un aperçu.
- Le realm de dev n'est importé que s'il n'existe pas : changer `realm-ludinator.json` demande `docker compose down -v` puis `make keycloak` (déjà documenté dans AGENTS.md).
- Passkeys : seulement en HTTPS ou sur `localhost` ; l'interface conditionnelle dépend du navigateur (Firefox moins bien géré) : le bouton « Se connecter avec une passkey » reste toujours là.
- L'app change très peu : `KeycloakAuthSession` appelle déjà `kc.login()` ; le client `ludinator-web` reste public PKCE sans « direct grants ». Seul ajout : le bouton « Ajouter une passkey » dans « Moi » (voir Passkeys).
- Design system : les règles de `docs/design-system.md` s'appliquent au thème (jetons seulement, contraste, cibles 44 px, thème contrasté).
- `docker-compose.override.yml` (port 18080) appartient à l'utilisatrice : ne pas le modifier ; ce qui est ajouté va dans `docker-compose.yml`.

## Approches envisagées

| Approche | Pour | Contre | Choix |
|---|---|---|---|
| **A. Thème Keycloak classique avec nos gabarits** (FreeMarker, parent `base` ou `keycloak.v2`), HTML simple avec les classes et jetons du design system | même approche que l'app (HTML/CSS sans framework) ; contrôle total de la page ; test de garde possible | un langage de gabarits de plus ; pages réécrites à revérifier à chaque montée de Keycloak | **retenue par l'utilisatrice** |
| B. Thème par défaut repeint en CSS | rapide | balisage PatternFly qui se plie mal au design system ; peu de contrôle sur Google en premier et les cibles tactiles | écartée |
| C. Keycloakify (thème en React) | outillage moderne | ajoute React et une chaîne de build juste pour le login, dans un projet sans framework | écartée |
| (Page de connexion dans l'app, mot de passe envoyé à Keycloak) | — | déconseillé (ROPC), Google et passkeys impossibles | exclue |

## Conception

### Pages et parcours

Pages réécrites (les autres gardent le gabarit parent, restylé par le CSS du thème) :

- **Connexion** : titre « Ludinator », bouton principal « Continuer avec Google », séparateur « ou », champ « E-mail ou identifiant » (qui propose la passkey du téléphone quand il y en a une), « Mot de passe », bouton « Se connecter », bouton secondaire « Se connecter avec une passkey », lien « Créer un compte ».
- **Créer un compte** : « Continuer avec Google » aussi en haut ; puis Prénom, Nom, E-mail, Mot de passe, Confirmation. Prénom et nom obligatoires : le nom du compte sert à proposer le bon bénévole dans Admin › Comptes.
- **Compléter le profil** (premier passage Google, si un champ manque) et **compte déjà existant** (une adresse Google qui correspond à un compte e-mail : Keycloak demande de confirmer une fois avec le mot de passe de ce compte, puis relie les deux — comportement par défaut de Keycloak, gardé).
- **Ajouter une passkey** (après la première connexion, en option) : « Se connecter avec Face ID ou ton empreinte la prochaine fois ? » avec « Ajouter une passkey » et « Plus tard ». « Plus tard » ne redemande pas (mécanisme exact à choisir par le constructeur dans Keycloak ; ne jamais bloquer). Pour en ajouter une plus tard : bouton dans « Moi » (voir Passkeys). La même page sert aux deux.
- **Messages d'erreur et d'information** (identifiants invalides, lien expiré, compte désactivé) : brique notice du design system.

Croquis (téléphone) :

```
┌──────────────────────────┐
│        Ludinator         │
│                          │
│ [  Continuer avec Google ]│  ← primaire, pleine largeur
│          ── ou ──        │
│ E-mail ou identifiant    │
│ [______________________] │
│ Mot de passe             │
│ [______________________] │
│ [      Se connecter     ]│
│ [Se connecter avec une   │
│        passkey         ] │  ← secondaire
│   Pas de compte ?        │
│   Créer un compte        │
└──────────────────────────┘
```

Textes : français, tutoiement, inclusif là où il faut (« Connecté·e »), ponctuation française. Fichier `messages_fr.properties` du thème ; realm en `fr` par défaut (`internationalizationEnabled`, `defaultLocale: fr`, `supportedLocales: [fr]`).

### Thème

- Dossier `keycloak/themes/ludinator/login/` : `theme.properties`, gabarits réécrits, `messages/messages_fr.properties`, `resources/css/`.
- CSS : `tokens.generated.css` (sortie de `npm run tokens`) copié dans le thème par le script `tokens` (ou un script dédié), plus une feuille de thème qui n'utilise que des jetons et reprend les briques `.ds-button`, `.ds-field`, `.ds-notice`, `.ds-page`. Thème contrasté via la même préférence que l'app si possible ; sinon `prefers-contrast`.
- Tests (Vitest, lecture des fichiers comme pour les autres gardes CSS) : la copie des jetons est identique à la source ; aucune couleur, espacement ou `z-index` en dur ; aucun attribut `style` dans les gabarits ; tous les textes affichés viennent de `messages_fr.properties` ; chaque clé utilisée existe.
- `docker-compose.yml` monte `./keycloak/themes` en lecture seule ; le realm déclare `loginTheme: "ludinator"`.

### Google

- Realm : fournisseur `google` (`providerId: google`), `clientId: "${GOOGLE_CLIENT_ID}"`, `clientSecret: "${vault.google-client-secret}"`, `trustEmail: true` (Google vérifie les adresses), flux de première connexion par défaut (revue du profil si incomplet ; relier un compte existant seulement après preuve).
- Un compte créé par Google arrive **sans rôle** → « en attente » dans Admin › Comptes, comme aujourd'hui.
- Côté Google Cloud (fait par l'utilisatrice, documenté pas à pas) : client OAuth « Application Web », URI de redirection `http://localhost:${KEYCLOAK_PORT}/realms/ludinator/broker/google/endpoint`.

### Secrets (déclaratif, comme un `.env`)

- **Identifiant Google** (non secret) : variable `GOOGLE_CLIENT_ID` dans `.env.keycloak` (ignoré par git), passé par `env_file:` ; le realm le référence en `${GOOGLE_CLIENT_ID}` (substitution à l'import — à confirmer sur 26.4 par le constructeur ; sinon même mécanisme de coffre).
- **Secret Google** : coffre de fichiers Keycloak. `docker-compose.yml` déclare un secret Docker `file: ./secrets/ludinator_google-client-secret` monté dans `/run/secrets`, et Keycloak démarre avec `--vault=file --vault-dir=/run/secrets`. Nom du fichier : realm + clé (`ludinator_google-client-secret`, résolveur par défaut `REALM_UNDERSCORE_KEY`). Le secret n'est ni dans la base Keycloak, ni dans l'environnement, ni dans le dépôt.
- Commités : `.env.keycloak.example` (valeurs vides), `secrets/README.md` (comment créer le fichier, droits `600`), entrées `.gitignore` (`.env.keycloak`, `secrets/*` sauf le README).
- Test de garde : le realm ne contient pas de valeur de secret Google (seulement les références) ; `.gitignore` couvre `.env.keycloak` et `secrets/`.
- Sans fichiers (personne qui n'a pas configuré Google) : Keycloak démarre quand même, le bouton Google échoue proprement ; documenter.
- Production (plus tard) : NAS → même secret Docker ; Railway → variable chiffrée de la plateforme écrite dans le coffre par un script de démarrage. Le realm reste identique.

### Passkeys

- Politique « WebAuthn Passwordless » avec « Enable Passkeys » activé, `rpEntityName` « Ludinator », vérification de l'utilisateur requise.
- Flux navigateur : identifiant/mot de passe **ou** passkey (interface conditionnelle + bouton modal) ; la passkey ne remplace pas le mot de passe.
- Après la première connexion : proposition facultative d'ajouter une passkey (voir « Pages »).
- **Plus tard, depuis l'app** (décision de l'utilisatrice) : bouton secondaire « Ajouter une passkey » dans le panneau « Moi » du shell. Il appelle une nouvelle méthode du port `AuthSession` (par exemple `addPasskey()`), que `KeycloakAuthSession` implémente par `kc.login({ action: 'webauthn-register-passwordless' })` (action d'application Keycloak) ; `FakeAuthSession` l'implémente pour les tests. Au retour, l'utilisateur revient sur la page où il était. Visible seulement connecté·e, en ligne (hors ligne : bouton `aria-disabled`, comme les autres actions en ligne). TDD : AppShell, KeycloakAuthSession, bootstrap.
- Tout passe dans `realm-ludinator.json` (déclaratif) et dans les tests de `keycloak/realm.test.ts`.

### Documentation

- AGENTS.md (section Keycloak) : version 26.4, thème, Google, coffre et fichiers à créer, passkeys sur `localhost` seulement.
- Pas-à-pas Google Cloud dans `secrets/README.md` (ou un `docs/keycloak-google.md`).

## Risque accepté en dev : adresse e-mail d'un autre membre

Décision de l'utilisatrice (2026-12-21) : accepté en dev, noté ici. Sans vérification d'e-mail, quelqu'un peut créer un compte e-mail/mot de passe avec l'adresse d'un autre membre. Le vrai membre, en passant par Google, est alors bloqué sur la page « compte déjà existant » (Keycloak demande le mot de passe d'un compte qu'il n'a pas créé), et Admin › Comptes ne montre ni l'e-mail ni « via Google » pour distinguer les comptes. Correctif prévu à l'étape production : serveur d'e-mails et vérification de l'adresse à la création du compte (noté dans `docs/superpowers/backlog.md`). En dev, l'admin peut supprimer le faux compte dans la console Keycloak.

## Choix faits par Claude (à vérifier à la lecture)

- **Thème contrasté** : la préférence de l'app (`ludinator:theme` dans le localStorage de l'app) n'est pas lisible depuis Keycloak (autre port) : le thème suit `prefers-contrast: more` du téléphone.
- **Fichiers de secrets absents** : `docker compose` refuserait de démarrer ; `make keycloak` crée des fichiers vides s'ils manquent (et `env_file` en `required: false`), Keycloak démarre et seul le bouton Google échoue proprement.
- **Création de compte** : l'e-mail sert d'identifiant (pas de champ « identifiant » à inventer) ; les comptes de dev existants (`admin`, `staff`, `visiteur`) gardent leur identifiant.

## Laissé au constructeur

- Parent du thème (`base` ou `keycloak.v2`) et liste exacte des gabarits à réécrire, selon ce que 26.4 rend nécessaire pour les pages ci-dessus.
- Mécanisme exact de la proposition « Ajouter une passkey » sans blocage.
- Substitution `${GOOGLE_CLIENT_ID}` à l'import en 26.4 (sinon coffre aussi pour l'identifiant).
- Découpage en tâches (proposé : montée 26.4 + i18n ; thème et gardes ; Google + coffre ; passkeys, dont le bouton dans « Moi » ; documentation ; démo).

## Validation

Démo en dev : connexion mot de passe sur téléphone (ou mode mobile), création de compte, Google de bout en bout (compte « en attente » dans Admin › Comptes), relier un compte Google à un compte e-mail existant, ajouter une passkey (proposition après la première connexion, puis depuis « Moi ») et se reconnecter avec, thème contrasté. `npm test`, `npm run test:server`, type-check et build verts ; `git grep` ne trouve aucun secret.
