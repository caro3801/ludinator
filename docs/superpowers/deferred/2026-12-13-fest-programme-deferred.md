# Fest — « Programme, inscriptions et configuration des activités » : points reportés

Plan : `docs/superpowers/plans/2026-12-13-fest-programme.md` (branche `fest-programme`). Chaque tâche a été relue, la démo a été faite le 2026-12-14, puis toute la branche a été relue sous 4 angles (conformité à la spec, serveur, client et accessibilité, architecture et tests), avec un tri des points mineurs laissés par les relectures de tâche. Chaque point a été contre-vérifié (3 vérificateurs pour les importants). Une seule vague de corrections (6 importants, 12 mineurs, commits 3e12c43..08c00eb) a ensuite été relue : propre.

## Changements de comportement à connaître
- Supprimer un créneau ou une activité envoie la liste des inscriptions vues par l'admin. Si elles ont changé entre-temps (commande rejouée plus tard depuis la file hors ligne), le serveur refuse et n'efface aucun nom : « Les inscriptions ont changé entre-temps : rien n'a été supprimé. »
- La recherche trouve aussi les noms encore « à envoyer ».
- Nouveaux messages pour lecteur d'écran : « Léa ajouté·e » ou « Léa à envoyer » après « Valider », et le nombre de créneaux trouvés par la recherche.
- Le champ « Nom » est limité à 100 caractères.
- SQLite `secure_delete` est activé : un nom effacé ne reste pas lisible dans le fichier.
- Les événements sont rejoués dans l'ordre d'ajout, plus dans l'ordre de l'horloge du serveur.

## Tranché le 2026-12-14
- **Commande rejouée déjà appliquée** (accusé perdu) : le serveur répond un succès idempotent `{ id, ok: true, duplicate: true }` sans réexécuter la commande ni diffuser ; l'écran la traite comme acceptée (b1423a6).
- **Avertissement de modification d'un créneau** : la liste d'attente est comptée à part, « 3 inscrit·es, 2 en attente ne seront pas prévenu·es. » (singulier « 1 inscrit·e ne sera pas prévenu·e. », partie « en attente » omise si vide) (443dcb5).
- **Toast d'une inscription en file refusée** : il nomme la personne, brièvement, « Léa non inscrit·e : cet élément n'existe plus. » ; sans nom, le message de refus seul (d35fe05).
- **Textes inclusifs** gardés : « Léa est déjà inscrit·e sur ce créneau, l'inscrire quand même ? » et « Léa désinscrit·e » ; spec et plan mis à jour (bc053f8).
- **AGENTS.md** documente l'exception du registre `person_names` et `EventEffects` (bc053f8).
- **Sélecteur de section de Fest** : il défile avec le Programme et sort de l'écran quand celui-ci est long. Gardé ainsi pour l'instant (comme Crew ; chaque appareil reste sur sa dernière vue). À revoir si ça gêne au festival : le rendre collant sous la barre du haut, d'abord dans le design system, puis pour Fest et Crew.
- **Messages pour lecteur d'écran** validés tels quels : « Léa ajouté·e », « Léa à envoyer », « N créneaux », « Aucun créneau ne correspond à ta recherche. ».

## Comportement et accessibilité
- « Désinscrire » ou « Corriger » hors ligne n'affiche pas d'état « à envoyer » ; un second appui plus tard donne « Cet élément n'existe plus. »
- Le tiroir « Nouvelle activité » retrouve son activité par son nom : il peut prendre celle d'un autre admin créée au même moment avec le même nom.
- Pendant une recherche, une liste de personnes refermée se rouvre au prochain état reçu.
- Après la suppression d'une activité, le tiroir affiche brièvement « n'existe plus » avant de se fermer (le titre garde maintenant le nom).
- Si les jours du festival changent pendant qu'un formulaire de créneau est ouvert, ses options de jour restent anciennes jusqu'à sa réouverture.
- Le message « ajouté·e » est dit aussi quand la personne part en liste d'attente ou est refusée ensuite ; deux envois du même nom de suite peuvent ne pas être réannoncés.
- Les limites d'un créneau sont modifiables côté serveur sans jours de festival (après une remise à zéro de Crew), mais l'écran masque encore « Modifier » dans ce cas.

## Architecture et performance
- Chaque état reçu reconstruit le Programme deux fois (et la recherche annoncée recalcule une troisième fois la vue).
- L'écran Fest crée lui-même l'adaptateur de stockage de la dernière vue ; il devrait le recevoir.
- La règle « un nom par activité » reste dans le handler serveur au lieu des cas d'usage.
- `EventStore.replayModule` n'est plus utilisé que par les tests.
- Le `TimeWindow` de Fest est une copie de celui de Crew.

## Tests
- Manquent : Annuler → toast de liste d'attente, focus après suppressions, staff ne peut pas ouvrir le tiroir ; passages de refus non testés dans `festRefusals` ; cas limites de `programmeView` ; projection des événements de la tâche 5.
- Aides de test fragiles dans `FestCommandHandler.test.ts` (heures sur 2 chiffres, id fixe de l'événement des jours).
- Bruit de sortie toujours présent (`getContext`, `[accounts]`).
- Un test `wireFest` (`screen.online`) a été écrit juste après le code.
