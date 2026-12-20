# Avant le festival : corrections choisies (points 1 à 7 du tri)

Date : 2026-12-20 · Branche `avant-festival` · Source : `docs/superpowers/deferred/2026-12-20-triage-avant-festival.md`.
Décision de l'utilisatrice : « fait tous les points et lance la repet ».

Méthode : TDD strict (test rouge vu, puis code), hexagonal, CQRS/ES (aucune écriture d'état directe, aucun événement passé modifié), design system seulement. Un commit par tâche. Tout changement d'un composant partagé (WsClient, toaster, tiroir, shell) : chercher tous les appels et ajouter un test de non-régression pour les autres écrans.

## Tâche A — Serveur Crew : homonymes et longueur des noms (points 5 et 6)

- `CreateVolunteer` : le contrôle d'homonyme compare `normalizeName(v.name)` (objets simples `{ id, name }` de la projection) à `normalizeName(name)`. Refus : message existant « Un bénévole avec le nom "Léa" existe déjà. » (`VolunteerAlreadyExistsError`).
- `UpdateVolunteerName` : même contrôle, en excluant le bénévole renommé lui-même.
- `LinkAccount` sans `volunteerId` (crée un bénévole au nom du compte) : refuse aussi l'homonyme, même message ; l'admin choisit alors le bénévole existant dans la liste.
- `VolunteerName` : espaces multiples réduits à un seul, 100 caractères maximum (comme le nom d'un·e participant·e Fest ; réutiliser la limite partagée si elle existe). Contrôle seulement sur les commandes : le rejeu d'anciens événements avec un nom long ne doit pas lever d'erreur.
- Texte français du refus de longueur : « Nom trop long (100 caractères maximum). » (Planning et Admin › Comptes) ; champs de saisie de nom de bénévole avec `maxlength="100"`.

## Tâche B — Client : connexion et file hors ligne (points 2, 4, 7)

- **Point 2** : une commande envoyée par `send` (donc en file) dont la connexion tombe avant l'accusé ne rejette pas l'appelant : sa promesse attend que la commande soit acceptée (résolue) ou vraiment refusée par le serveur (rejetée), ou l'arrêt définitif `auth-refused`. Aucun écran ne doit plus afficher « Action impossible. » pour une commande qui passera plus tard. `sendNow` garde son comportement (`connection-lost`). Test : fausse socket coupée au milieu du rejeu de la file.
- **Point 4** : à la déconnexion (« Se déconnecter » du panneau « Moi »), file vide → clé `ludinator:queue:<compte>` supprimée ; file non vide → confirmation dans le panneau : « 2 actions pas encore envoyées seront perdues. » (singulier « 1 action pas encore envoyée sera perdue. »), boutons « Se déconnecter quand même » et « Annuler » ; confirmer supprime la file puis déconnecte. À la connexion, les files vides (`[]`) des autres comptes sont supprimées.
- **Point 7** : plus de passage à « Hors ligne » à chaque expiration du jeton : le client renouvelle le jeton et se ré-identifie sur la même socket avant l'expiration (≈ 30 s avant `exp`), et le serveur accepte cette ré-identification sans couper l'identité ; le badge ne change pas.

## Tâche C — Fest : désinscrire et corriger hors ligne (point 3)

- Une `CancelRegistration` en file : la ligne de la personne reste, marquée « désinscription à envoyer » ; ses boutons « Désinscrire » et « Corriger » sont `aria-disabled="true"` et ignorent les clics.
- Une `UpdateRegistration` en file : la ligne montre le nouveau nom, marqué « à envoyer », mêmes boutons inactifs.
- Message pour lecteur d'écran après l'action hors ligne : « Noé : désinscription à envoyer » / « Noé à envoyer ».
- Dès l'accusé du serveur (ou le refus), la ligne redevient normale ; un refus garde le toast existant.

## Point 1 — Réinitialisation de l'édition

Pas de code : vérifié pendant la répétition sur une copie de la base (`2026-12-20-repetition.md`), à faire au déploiement depuis `/admin.html`.

## Répétition (phase 2)

Script Bun jetable sur une copie de `ludinator.db` (via `CommandDispatcher`) + mesure de la reconstruction avec ~2 000 entrées ; résultats dans `docs/superpowers/deferred/2026-12-20-repetition.md`. Puis démo manuelle Crew + Fest + Admin avec l'utilisatrice, corrections comprises.

## Fin

Relecture finale (4 angles), démo, fusion seulement sur demande.
