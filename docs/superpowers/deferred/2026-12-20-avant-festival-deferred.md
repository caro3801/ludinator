# Avant le festival : points reportés

Plan : `docs/superpowers/plans/2026-12-20-avant-festival.md` (branche `avant-festival`). Les trois tâches ont été relues sous trois angles (client et connexion, Fest, Crew et Admin). Deux points importants ont été corrigés : une ligne restait « à envoyer » après un accusé « déjà fait » (c6285c6), et un renouvellement de jeton raté au mauvais moment bloquait l'appareil sur « Hors ligne » (e36c708). Dans le même commit e36c708 : refus d'un renouvellement fait avec le jeton d'un autre compte, et rejet de l'appelant d'une commande `admin` mise en file.

## Changements de comportement à connaître
- Une file hors ligne se vide une commande à la fois, dans l'ordre ; une coupure ne fait plus jamais échouer l'appelant d'un `send` (seul un vrai refus ou `auth-refused` le fait).
- « Se déconnecter » avec des actions en attente demande « 2 actions pas encore envoyées seront perdues. » ; les files vides des autres comptes sont supprimées à la connexion.
- Le jeton est renouvelé sur la même connexion 30 s avant son expiration (`expiresIn` dans la réponse d'identification).
- Une ligne corrigée hors ligne est verrouillée jusqu'à l'envoi : on ne peut pas corriger une faute de frappe ni désinscrire cette personne avant le retour du réseau.
- La confirmation « Réinitialiser Crew » dit que les jours du festival et les liens des comptes sont aussi effacés.

## Fest
- Hors ligne, « Désinscrire » donne deux annonces contradictoires : « Noé : désinscription à envoyer » et le toast « Noé désinscrit·e ».
- La région `actionStatus` n'est jamais vidée : deux annonces identiques de suite ne sont pas répétées.
- Une désinscription ou correction en file refusée après un rechargement ne montre pas de toast (déjà le cas avant).
- Bref retour de l'ancienne ligne après un rechargement, entre l'accusé et l'état suivant.
- Le contrôle d'homonyme à l'inscription ignore les corrections en attente.
- Le compte « N à envoyer » dépend de la recherche et mélange nouvelles inscriptions et changements.

## Client et connexion
- Une commande envoyée pendant qu'une file se vide passe devant les plus anciennes (déjà le cas avant) ; elle peut être refusée si elle dépend de l'une d'elles.
- La confirmation de déconnexion peut afficher un nombre périmé si « Moi » est refermé puis rouvert.
- Sur la page « Accès en attente » (sans rôle), se déconnecter ne nettoie pas la file de ce compte.
- `#incrementRetry` réécrit `[]` après `discardQueue()` (nettoyé à la connexion suivante).
- Renouvellement à exactement 30 s : keycloak-js peut renvoyer le même jeton, un essai de plus 5 s après.

## Crew et Admin
- Admin › Comptes : si le nom du compte est celui d'un bénévole déjà relié, le rôle staff est donné mais le lien est refusé (homonyme), sans indiquer quoi faire.
- `normalizeName` : « Jean·ne » est un homonyme de « Jeanne » ; les espaces de largeur nulle passent.
- `VolunteerName` : le drapeau statique de rejeu fonctionne mais est fragile (une fabrique privée serait plus claire).
- L'ajout en lot ne signale pas les lignes de plus de 100 caractères dans l'aperçu (le serveur les refuse en français).
- Le message de réinitialisation de Crew pourrait dire que Fest perd aussi sa liste de jours.

## Performance (répétition)
Mesures : la reconstruction de Fest coûte ~20 ms à 2 000 entrées, ~105 ms à 5 000. Le tri par insertion est traité dans le plan des points mineurs. **Décision de l'utilisatrice (2026-12-20) : rien d'autre à faire tant que ce n'est pas relevé comme un problème.** Deux sujets distincts, à reprendre seulement si besoin :

- **A — Serveur : tout le journal est rejoué à chaque commande.** `FestProjection.rebuild()` relit tous les événements depuis la dernière réinitialisation, deux à trois fois par commande (validation `FestCommandHandler.ts:125`, diffusion `CommandDispatcher.ts:96`, jours des créneaux `CommandDispatcher.ts:65`). Piste : projection gardée en mémoire et mise à jour événement par événement, plus éventuellement un snapshot persistant (état + position du dernier événement) pour le démarrage. Le snapshot reste un cache recalculable ; le journal reste la seule source de vérité ; la réinitialisation remet la projection à zéro ; les noms (`person_names`) restent hors du journal.
- **B — Réseau : l'état complet est envoyé à chaque téléphone après chaque commande** (~140 Ko par clic et par téléphone à 2 000 entrées, ~140 Mo sur la journée). Le snapshot n'y change rien. Piste : envoyer seulement les changements (l'événement), appliqués par le téléphone, avec resynchronisation complète s'il en rate un. Vrai changement d'architecture (protocole, écrans Fest et Crew) : un plan à part.

## Après les points mineurs (relecture du 2026-12-20, branche `mineurs`)
Traités dans `mineurs` : tous les points Fest, Client et Crew/Admin listés ci-dessus. La relecture a trouvé un point important, corrigé (715303c) : l'envoi strictement une commande à la fois bloquait toutes les saisies derrière un accusé perdu ; une commande repart tout de suite hors rejeu, et un rejeu sans accusé pendant 20 s ferme la connexion pour reprendre. Restent :

- **Fest** : une désinscription refusée après rechargement dont l'inscription n'existe plus n'a pas de nom dans le toast ; même refus formulé différemment selon qu'une promesse attend (« Cet élément n'existe plus. ») ou non (« Noé non désinscrit·e : … ») ; correction en file contredite par un autre poste puis accusé « déjà fait » : « à envoyer » jusqu'au prochain état ; une désinscription en attente compte encore comme homonyme ; minuterie d'annonce non effacée au retrait de l'écran.
- **Client** : deux onglets du même compte pendant un rejeu peuvent encore perdre une commande (lecture-écriture du localStorage non atomique) ; un gros arriéré se vide à un aller-retour par commande ; une commande de plus de 64 Ko bloquerait la tête de file (aucun appelant ne peut en produire) ; envisager `closeOnBackpressureLimit: true` côté serveur.
- **Crew** : avec la nouvelle `normalizeName`, deux anciens bénévoles devenus homonymes ne peuvent plus être renommés (même une correction de casse) ; aperçu de l'ajout en lot sans `aria-invalid` ; ordre des lignes perdu après un refus.
- **Performance** : l'insertion des entrées copie encore le tableau à chaque ajout (`toSpliced`) ; ~25 ms à 5 000 entrées, surtout la lecture SQLite.
