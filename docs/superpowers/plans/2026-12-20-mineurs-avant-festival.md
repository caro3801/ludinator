# Points mineurs de la relecture « avant le festival »

Date : 2026-12-20 · Branche `mineurs` · Source : `docs/superpowers/deferred/2026-12-20-avant-festival-deferred.md`. Décision de l'utilisatrice : « ok va pour les points mineurs ».

Méthode : TDD strict (test rouge vu), hexagonal, CQRS/ES, design system seulement. Tout changement partagé (WsClient, `normalizeName`, shell) : chercher tous les appels, test de non-régression pour les autres écrans.
Hors périmètre : l'envoi de tout l'état Fest à chaque commande (changement d'architecture, reste reporté) ; les « changements de comportement à connaître » (rien à faire).

## Tâche F — Fest
1. Hors ligne, « Désinscrire » ne donne plus qu'une annonce : le toast dit « Noé : désinscription à envoyer » (avec « Annuler ») ; `actionStatus` n'est plus rempli pour une désinscription. En ligne, rien ne change (« Noé désinscrit·e »).
2. `actionStatus` est vidé avant chaque nouveau texte : deux annonces identiques de suite sont bien répétées.
3. Une désinscription ou correction en file refusée sans promesse vivante (après un rechargement) montre un toast : « Noé non désinscrit·e : {raison} » / « Noé non corrigé·e : {raison} » (raison = texte de refus existant, comme « Léa non inscrit·e : … » ; sans nom : la raison seule). Un refus avec promesse vivante garde son toast actuel, une seule fois.
4. Après un rechargement, un changement vu en file reste marqué jusqu'à l'état suivant (plus de bref retour de l'ancienne ligne), comme `PendingRegistrations`.
5. Le contrôle d'homonyme à l'inscription compare aux noms affichés (corrections en attente comprises).
6. « N à envoyer » se compte sur le créneau entier, pas sur le résultat de la recherche.

## Tâche C — Client et connexion
1. Une commande envoyée pendant qu'une file se vide est seulement ajoutée à la file et part après les plus anciennes (le rejeu relit la file au fur et à mesure).
2. La confirmation de déconnexion est recalculée à chaque ouverture de « Moi » (fermer « Moi » remet le bouton « Se déconnecter »).
3. Page « Accès en attente » (sans rôle) : « Se déconnecter » applique la même règle à la file de ce compte (vide → supprimée ; non vide → même confirmation).
4. `#incrementRetry` ne réécrit pas `[]` quand la file a été supprimée.
5. Renouvellement du jeton 35 s avant l'expiration (au lieu de 30 s, pour que keycloak-js renvoie bien un nouveau jeton).

## Tâche A — Crew, Admin, performance
1. Admin › Comptes : quand le lien est refusé pour homonyme, le message dit quoi faire : « … existe déjà : choisis-le dans la liste avec « Modifier ». » (adapter au libellé réel du bouton de la ligne).
2. `normalizeName` : `\p{M}` après NFD au lieu de `\p{Diacritic}` (« Jean·ne » n'est plus un homonyme de « Jeanne », `^` et `¨` isolés gardés), et les caractères invisibles (`\p{Cf}`, espaces de largeur nulle) retirés. Tests : tabulation, espace insécable, chaîne vide. Utilisé aussi par Fest : vérifier ses tests.
3. `VolunteerName` : fabrique privée pour le rejeu à la place du drapeau statique (refactorisation, comportement identique).
4. Ajout en lot : l'aperçu signale chaque ligne de plus de 100 caractères avec « Nom trop long (100 caractères maximum). » et ne l'envoie pas.
5. Confirmation « Réinitialiser Crew » : « Toutes les données Crew seront effacées. Les jours du festival (utilisés aussi par Fest) et les liens des comptes seront aussi effacés. Cette action est irréversible. »
6. Projection Fest : insertion des entrées par recherche dichotomique (plus de O(n²)) ; même ordre (heure de clic, puis ordre d'arrivée) ; mesurer avant/après avec 5 000 entrées.

## Fin
Relecture (3 angles), démo, fusion et poussée seulement sur demande.
