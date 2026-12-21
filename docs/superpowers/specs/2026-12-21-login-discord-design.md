# Connexion avec Discord — design (court)

Suite de `2026-12-20-login-keycloak-design.md` (page de connexion Keycloak, Google, passkeys), dont toutes les règles restent valables.

## Intention

Tous les bénévoles de l'association sont sur Discord. « Continuer avec Discord » devient le chemin normal pour entrer dans l'app, sur téléphone, en un clic.

## Décisions de l'utilisatrice (2026-12-21)

- **Discord en bouton principal**, en premier.
- **Google gardé**, en bouton secondaire juste en dessous.
- Le formulaire e-mail / mot de passe, « Créer un compte » et « Se connecter avec une passkey » restent tels quels (solution de secours).
- **Inscription sans mot de passe abandonnée** (essai `spike-passkey-signup`) : avec Discord pour tous elle sert peu, et un onglet fermé en cours d'inscription laisse un compte sans aucun moyen de connexion.

## Approches

| Approche | Pour | Contre |
|---|---|---|
| **Fournisseur générique « OAuth v2 » intégré à Keycloak 26.4** (retenue) | déclaratif, sans code tiers, vérifié de bout en bout contre un faux Discord (essai `spike-discord`, 1819aff) | réglages d'URL et de claims à la main |
| Fournisseur OpenID Connect sur la découverte de Discord | encore plus standard | la doc Discord ne liste ni le scope `openid` ni ses claims : à n'essayer qu'avec une vraie application |
| Extension communautaire `keycloak-discord` | bouton « Discord » natif | plus maintenue, bâtie pour 26.0.5, casse à partir de 26.5 |

## Ce qui est décidé

- **Realm** : fournisseur `alias: "discord"`, `providerId: "oauth2"`, `displayName: "Discord"`, `guiOrder` 1 (Google : 2). Adresses Discord documentées (`https://discord.com/oauth2/authorize`, `https://discord.com/api/oauth2/token`, `https://discord.com/api/users/@me`), scope `identify email`, PKCE S256, `client_secret_post`. Claims : `id` → identifiant, `username` → nom d'utilisateur, `email` → e-mail ; **aucun** claim de prénom ou de nom (on ne devine pas le prénom depuis le pseudo). `trustEmail: false` (ce fournisseur ignore l'indicateur `verified` de Discord). Flux de première connexion par défaut : un compte existant n'est relié qu'après preuve.
- **Première connexion** : la page « Compléter ton profil » (notre gabarit) demande Prénom et Nom, obligatoires, pour que l'admin puisse relier le compte à un bénévole. Le compte arrive « en attente », sans rôle, comme avec Google.
- **Secrets**, même schéma que Google : `DISCORD_CLIENT_ID` dans `.env.keycloak` (substitué à l'import), secret dans le coffre (`${vault.discord-client-secret}`, fichier `secrets/ludinator_discord-client-secret`, monté par un `secrets:` de compose). `make keycloak` crée le fichier vide s'il manque ; Keycloak démarre sans Discord configuré. `.env.keycloak.example` gagne `DISCORD_CLIENT_ID=`.
- **Thème** : « Continuer avec Discord » en `ds-button--primary`, Google en `ds-button--secondary`, chacun avec son logo. Les logos Phosphor `discord-logo` et `google-logo` passent d'abord par le design system (test d'abord, catalogue). Les textes d'erreur de Keycloak qu'on peut voir quand Discord n'est pas configuré ou refuse sont redéfinis en français, tutoiement.
- **Docs** : section Discord dans `secrets/README.md` (étapes du Discord Developer Portal, URI de redirection `http://localhost:${KEYCLOAK_PORT}/realms/ludinator/broker/discord/endpoint`, « Public Client » désactivé, aucun scope à cocher), AGENTS.md.
- **Tests** : mêmes gardes que Google (realm, secrets, gitignore, aucune valeur de secret, ordre des boutons, clés de messages, tutoiement).

## Laissé au constructeur

- L'endroit exact des logos dans le design system (icône existante vs nouvelle brique) — en suivant `docs/design-system.md`.
- Le mappeur Keycloak éventuel pour garder le pseudo Discord comme attribut (utile à l'admin), s'il est simple.

## Validation

Démo avec ta vraie application Discord : connexion Discord sur téléphone, « Compléter ton profil », compte « en attente » dans Admin › Comptes, relier un compte Discord à un compte e-mail existant (doit demander le mot de passe), Google toujours là en secondaire.
