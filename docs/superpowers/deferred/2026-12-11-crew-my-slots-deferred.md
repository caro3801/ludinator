# Crew — « Mes créneaux » : points reportés

Plan : `docs/superpowers/plans/2026-12-11-crew-my-slots.md` (branche `crew-my-slots-plan`). Chaque tâche a été relue, la démo a été validée le 2026-12-12, puis toute la branche a été relue sous 4 angles (serveur, comportement de l'écran, design system et accessibilité, tests). Chaque point à corriger a été contre-vérifié, puis traité dans une seule vague de corrections (2 importants et 11 mineurs, commits 873eee2..6b23104), elle-même relue. Rien de bloquant ici.

## Changement de comportement à connaître
- Les boutons d'action indisponibles (envoi en cours, hors ligne) sont marqués `aria-disabled="true"` et ignorent les clics, au lieu d'être `disabled`. Ils restent ainsi focalisables, donc le focus clavier ne tombe plus sur la page. C'est le même motif qu'`AdminAccounts`.

## Comportement et accessibilité
- Après une perte de lien, le focus va sur le titre de la notice, et sinon sur le `h2`. Ces éléments sont reconstruits à chaque rendu (minuterie de 60 s, passage en ligne ou hors ligne), et le focus repart alors sur la page. Il faudrait garder ces cibles d'un rendu à l'autre.
- « Changer » reste actif pendant qu'un « Me retirer » du même créneau est en cours d'envoi. Le serveur refuse proprement le second envoi.
- `nextChangeSlotId` suppose qu'un seul bouton « Changer » est visible, ce qui est vrai aujourd'hui avec une seule carte.
- Tous les boutons « Je prends celui-ci » du panneau « Changer » ont le même nom accessible. Il faudrait y ajouter le poste et l'heure.
- Le libellé (`aria-label`) d'une ligne passée n'annonce pas le lieu.
- Quand il n'y a aucun créneau, « Plus de créneau prévu » et « Tu n'as pas encore de créneau. » s'affichent tous les deux.
- La liste du catalogue pour les lignes passées met un `aria-label` sur un `div` sans rôle.
- **résolu** (024e7d8 : la classe n'existe plus, chaque jour est une section du design system avec son titre `h3`). La classe `my-slots__day` n'a pas de CSS et ne sert qu'aux tests ; les titres de jour du panneau « Créneaux à pourvoir » sont des `h3` nus. Il faudrait une classe de titre du design system.
- `syncSections` remplace tous les boutons du sélecteur « Crew » quand le lien d'un admin change, ce qui fait perdre le focus. Il suffirait d'ajouter ou retirer le seul bouton `mine`.
- « Mes créneaux » reçoit la vue brute, pas `withoutPending`. Un admin relié voit donc un créneau dont la suppression est en attente, alors que le Planning le masque.
- Une affectation sur un ancien créneau hors festival (données anciennes) n'apparaît jamais dans « Mes créneaux ».
- Le titre « 4 juillet » est fabriqué en découpant la sortie de `frenchDateLabel`. Il faudrait un formateur jour et mois dans `editionDays`.

## Domaine et serveur
- La garantie de « dernière place » repose sur le fait que le dispatcher traite une commande à la fois, sans `await` entre lecture et écriture. Cette règle n'est écrite nulle part, et le test envoie les deux commandes l'une après l'autre, jamais en même temps.
- `TakeSlot` sur un créneau où la personne est déjà, et qui est au minimum, répond « already assigned » plutôt que « slot-full ». C'est voulu.
- `MoveToSlot` reçoit `editionId` mais ne s'en sert pas.
- `relativeLabel` ne prévoit rien quand `now >= end`, cas qu'aucun appelant ne produit.
- `festivalDays(...)` est calculé deux fois de la même façon dans `mySlots.ts` et `openSlots.ts`.
- La protection « envoi en cours / hors ligne » est dupliquée dans les deux panneaux.

## Tests
- La phase rouge des tests de `TakeSlot` / `LeaveSlot` n'a pas été capturée (les tests serveur de la tâche, eux, ont échoué d'abord).
- Le test d'intégration de la dernière place appelle `CommandDispatcher.handle` directement au lieu de passer par le harnais WebSocket, qui fixe l'acteur à admin.
- Pas de test pour : un compte relié à un bénévole supprimé (`forbidden`) ; la délégation par défaut de `notify` au shell ; « Annuler » hors ligne ; l'ordre « samedi d'abord » dans « Changer » (toutes les candidates de la fixture sont le samedi).
- Tests à durcir : l'ordre complet dans `openSlots` (seul `ids[0]` est vérifié) ; le libellé exact de l'édition ; la présence pilotée par les contrôles de l'éditeur ; le test de la file hors ligne qui appelle `send` directement.
- Cosmétique : indentation perdue dans `ConnectionGateway.test.ts` ; acteur construit en ligne dans `ConnectionGateway.ts` ; tests de payload de créneau rangés dans le `describe` de `SetEditionDays`.
- Le contrôle axe du catalogue a reçu un délai explicite de 20 s (commit 036cbb4) : sous la charge de la suite complète, il dépassait parfois 5 s. Le bruit « HTMLCanvasElement getContext » dans la sortie des tests existait déjà sur `main`.
