# Fest — « Compteur d'entrées » : points reportés

Plan : `docs/superpowers/plans/2026-12-13-fest-entries.md` (branche `fest-entries`). Chaque tâche a été relue, la démo a été validée le 2026-12-20, puis toute la branche a été relue sous 4 angles (conformité à la spec, serveur, client et accessibilité, architecture et tests), avec un tri des points mineurs des relectures de tâche. Aucun point important ; 11 mineurs confirmés, 6 corrigés (commits 5343480..10aa941), relus : propre.

## Changements de comportement à connaître
- Les boutons des 3 dernières saisies portent l'heure et le groupe : « Modifier la saisie de 14:32 · 2 adultes, 1 enfant » (idem « Supprimer », titre de la ligne en modification) ; les « − / + » de la ligne en modification sont nommés « Adultes (saisie de 14:32) ».
- Une saisie en cours de correction reste affichée (4e ligne) quand une saisie plus récente arrive ; si elle disparaît vraiment : « Cette saisie n'existe plus. »
- Une saisie en file à 0 personne ou au-delà de 99 n'est pas comptée ; la règle 0..99 n'existe plus qu'à un endroit (`isValidEntryGroup`).
- Design system : `DsToaster.show({ …, waitForAction: true })` fait attendre un message derrière un toast « Annuler » ouvert. Seuls les refus tardifs de saisies l'utilisent ; partout ailleurs un nouveau toast remplace l'ancien, comme avant.

## Tranché le 2026-12-20
- **Heure très ancienne** (téléphone mal réglé, jusqu'à 1970 si Fest n'a jamais été réinitialisé) : une heure de clic de plus de **12 heures** dans le passé par rapport au serveur est remplacée par l'heure du serveur, comme une heure de plus de 5 minutes dans le futur (`MAX_CLOCK_BEHIND_MS` à côté de `MAX_CLOCK_AHEAD_MS` dans `RecordEntry`). Ordre : le contrôle « antérieure à la dernière réinitialisation → refusée » s'applique **d'abord, sur l'heure du téléphone**, puis l'heure est bornée — sinon une répétition restée plus de 12 h dans une file serait ramenée à l'heure du serveur et comptée dans le vrai festival. Conséquence acceptée : après une réinitialisation, une heure de 1970 est refusée ; sans réinitialisation, elle compte à l'heure du serveur. Commits d01065e, ac3bd24.
- **Noms des boutons** des 3 dernières saisies (« Modifier la saisie de 14:32 · 2 adultes, 1 enfant », « Supprimer… », « Adultes (saisie de 14:32) ») : validés par l'utilisatrice.

## Comportement et accessibilité
- Après une remise à zéro, un téléphone resté hors ligne avec d'anciennes commandes de sous-compteurs reçoit une fois « Action refusée : vous n'avez pas les droits nécessaires. » (l'action a été retirée, pas refusée pour droits).
- Les totaux baissent une fraction de seconde entre l'accusé du serveur et l'état suivant.
- Une saisie en file garde l'heure du téléphone ; si le serveur la ramène à son heure, sa place dans « Dernières saisies » peut changer.
- Un refus en file de « Corriger » ou « Supprimer » n'est signalé que par la page qui l'a envoyé ; après rechargement, rien.
- Annuler hors ligne une saisie d'avant la réinitialisation donne un second toast de refus.
- Deux groupes identiques dans la même minute gardent le même nom de bouton (rien de visible ne les distingue).
- Un refus tardif qui attend derrière un toast « Annuler » reste caché tant que ce toast est ouvert (ils ne se ferment pas seuls).
- Préexistant : si la connexion tombe pendant un rejeu, l'appelant voit « Action impossible. » alors que la commande reste en file et passe plus tard.

## Architecture et performance
- La reconstruction de la projection est en O(n²) sur le nombre de saisies (insertion triée).
- `application/entries` dépend de `application/programme` pour `FestView` et les messages de refus.

## Tests
- Les nouveaux tests de régression ont été jugés « échouent sans la correction » par lecture, pas par réexécution sur l'ancien code (sauf le test réel du toaster dans `wireFest`, vérifié en retirant l'option).
