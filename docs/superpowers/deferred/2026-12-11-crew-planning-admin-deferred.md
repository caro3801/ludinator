# Crew — Planning admin : points reportés

Plan : `docs/superpowers/plans/2026-12-11-crew-planning-admin.md` (branche `crew-planning-admin`). Relecture de chaque tâche, relecture finale de toute la branche, une vague de corrections (1 critique, 8 importants, 4 mineurs corrigés) et sa relecture. Rien de bloquant ici. Les points sont à trier pendant la démo ou dans le plan 3.

## À décider à la démo

- **« Jour hors festival » (spec §5.4)** : **résolu** (2026-12-11). Décision de l'utilisateur : « il n'est pas possible qu'il y ait des jours hors festival à partir de maintenant ». Le signalement est remplacé par un invariant serveur (créneaux uniquement sur les jours du festival, retrait d'un jour refusé tant qu'il porte des créneaux, rejeu tolérant). Voir spec §5.4.
- **Filtres dans la vue Bénévoles.** Les puces de jours et « À compléter » y sont masquées (seule la recherche reste), parce qu'elles ne filtrent pas les personnes. Faut-il donner un sens aux jours, par exemple masquer les absents des jours choisis ?
- **Puce « À compléter » pressée.** Elle garde l'icône `warning` au lieu de `check`, et la variante `--warning` pressée prend les couleurs d'accent. L'état reste lisible (gras + `aria-pressed`). Il faut l'aligner sur la règle du design system, ou documenter l'exception.
- Les Statistiques ignorent les filtres partagés. Un poste sans créneau affiche « 0 / 0 créneaux complets » en ton `warning`.

## Données et domaine

- Les créneaux anciens mal formés (jour vide, heure vide) se rejouent tels quels, comme le veut le rejeu des journaux. Conséquences :
  - « NaN h » s'affiche dans les heures et les statistiques ;
  - « Copier les créneaux de… » refuse toute la copie, avec « Indique le jour. » ou « Heure invalide. », un message peu clair dans ce contexte.
  - La correction passe par « Modifier ».
- La présence accepte un nom de jour inconnu (« samdi »), qui ne correspondra jamais à aucun créneau.
- `conflictingVolunteerId` relit le message de `ConflictError` avec une expression régulière. Il faut la garder synchrone avec ce message.
- Le cache du modèle de lecture est indexé par objet vue. Une vue ne doit jamais être modifiée sur place, et aucune ne l'est aujourd'hui.
- `festivalDays` lève une erreur si une date stockée est invalide. C'est impossible par les commandes, mais un journal corrompu à la main la déclencherait.
- `SetEditionDays` vérifie les doublons deux fois : la vérification des noms de jour suffit.

## Interface et accessibilité

- Une seconde erreur de créneau identique n'est pas réannoncée, car la région live garde le même texte.
- Pendant l'adoption d'un nouveau poste, une seconde modification du nom est perdue.
- Si le poste disparaît, le panneau garde un titre vide.
- `dayControl` modifie le brouillon pendant le rendu.
- Nouveau poste : si le minimum est invalide, le blur du nom ne crée rien. Corriger ensuite le minimum ne crée pas le poste non plus, il faut repasser par le nom.
- Quand on supprime le seul créneau alors qu'un formulaire « nouveau créneau » est ouvert, le focus vise le bouton « + Ajouter », qui est caché à ce moment-là.
- Les jours filtrés sont élagués d'après la vue sans les suppressions en attente. Un jour dont tous les créneaux sont en attente de suppression perd sa puce, et « Annuler » ne la presse pas à nouveau.
- Panneau « Affecter » :
  - la confirmation forcée reste affichée après « Confirmer » jusqu'au prochain état, donc en cas de refus on peut renvoyer la commande ;
  - le panneau reste ouvert sur un créneau supprimé pendant son ouverture ;
  - le libellé « Personne de disponible. » est à valider.
- Éditeur de présence :
  - double rendu à chaque diffusion, donc une heure à moitié saisie peut être perdue ;
  - une valeur optimiste refusée n'est pas annulée tout de suite ;
  - l'`aria-label` du jour est en minuscules, alors que le libellé visible a une capitale.
- Ajout en lot : la zone de texte reste modifiable pendant l'envoi. L'ajout à la chaîne ne vérifie pas `isComposing` (saisie IME).
- Admin › Édition :
  - deux ajouts rapides avant la diffusion font que le second écrase le premier (la commande envoie la liste complète ; il faudrait désactiver les boutons pendant l'envoi) ;
  - une ancienne erreur n'est pas effacée lors d'un refus vide ou `forbidden` ;
  - le refus d'un retrait s'affiche sous le champ d'ajout.
- Déroulé : l'`aria-label` des lignes est plus long que le texte visible.
- Design system :
  - la hauteur minimale de la zone de texte utilise `1lh`, sans repli pour les navigateurs anciens ;
  - le soulignement en fort contraste et les couleurs de la puce `--warning` ne sont pas couverts par des assertions CSS ;
  - un titre de test de `catalogue.test` annonce une vérification qu'il ne fait pas.
- À vérifier en navigateur pendant la démo (jsdom ne le peut pas) :
  - cibles de 44 px ;
  - deux thèmes ;
  - contraste (désactivé dans les passes axe sous jsdom) ;
  - mise en page des lignes « déjà là » avec « Retirer » et des paires de boutons de confirmation.

## Tests

- Il manque des tests pour :
  - un poste sans créneau sous les filtres jours et recherche ;
  - plusieurs chevauchements dans « occupé·e » ;
  - le passage inchangé des champs dans `toCrewView` ;
  - « location conservée » de bout en bout pour le renommage, la suppression et la copie.
- Le test « ancien journal » de `editionDays` reconstruit un journal vide.
- Il manque une assertion explicite « aucun événement produit » sur le refus de `UpdateSlotInPost`.
- Le câblage des pages (`crew.ts`, `admin.ts`) n'a pas de test unitaire, comme les autres points d'entrée.
- Bruit `[accounts] unexpected error` dans la sortie de `test:server`, qui vient d'un test existant.
