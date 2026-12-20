# Répétition du jour du festival (partie automatique)

Date : 2026-12-20 · code = `main` (`c51458c`) · phase 2 de `plans/handoffs/PLAN_fest-phase-complete_2026-12-20.md`.

## Méthode

- Copie de `ludinator.db` dans le worktree (`rehearsal.db`, `perf.db`) ; la base d'origine n'est pas touchée.
- Scripts Bun jetables dans `/tmp/ludinator-rehearsal/` (non versionnés) : `EventStore` + `CommandDispatcher` + `ConnectionGateway` comme `server.ts`, avec un faux vérificateur de jeton (un compte `admin`, un compte `staff`). Toutes les écritures passent par des commandes `{ id, module, action, payload }` envoyées au `ConnectionGateway` : permissions, `admin/ResetModule`, idempotence et diffusion sont donc celles du serveur. Le SQL ne sert qu'à lire.
- Pas de Keycloak, pas de navigateur : l'écran, le hors ligne côté client et le badge restent pour la démo manuelle (voir la fin).

## État de la copie avant la répétition

- Journal : 60 événements (crew 30, fest 11, `mioum` 11, admin 1). Seul reset déjà fait : `mioum` (2026-05-28). Aucun reset Crew ni Fest (`lastResetAt` = null).
- Crew : 6 bénévoles, 3 postes (créneaux sur « samedi »), planning `editionId = edition-2024` (1 affectation), jours du festival `2026-12-18 → 2026-12-20`, aucun lien de compte.
- Fest : 2 activités, 4 inscriptions **sans nom** dans la projection (`person_names` est vide), 0 entrée (les anciens `SubCounterAdded` / `EntriesRecorded`, qui portent `edition-2024`, sont ignorés au rejeu).
- `edition-2024` n'apparaît que dans la projection Crew (le planning).

## Scénario et résultat par étape

| # | Étape | Résultat |
|---|---|---|
| 1 | Admin `SetEditionDays` (`2027-07-03`, `2027-07-04`) ; staff `admin/ResetModule` | OK ; staff refusé `forbidden` |
| 2 | Admin `ResetModule` crew puis fest | OK, chaque client identifié reçoit les deux états |
| 2 | `edition-2024` absent des projections ; Crew vide | OK |
| 2 | Jours du festival après le reset Crew | **Anomalie A** : `editionDays = []` |
| 3 | Postes Buvette (min 2) et Accueil, 3 créneaux sam./dim. ; un créneau « lundi » | OK ; « lundi » refusé « Ce jour ne fait pas partie du festival. » |
| 4 | `CreateVolunteer` « Camille » puis « camille » | **Anomalie B** : les deux sont créés |
| 4 | Staff non lié `TakeSlot` ; admin `LinkAccount` staff → Camille | refusé `forbidden` ; puis OK |
| 5 | Staff `TakeSlot` Buvette samedi 10-12 ; puis Accueil samedi 11-13 | OK ; chevauchement refusé (invariant) ; planning `edition-2026` |
| 5 | Staff `CreatePost` | refusé `forbidden` |
| 6 | Activité « Escape game », créneau samedi 14-15 (min 1, max 3) ; créneau « mardi » | OK ; « mardi » refusé |
| 7 | Staff inscrit Alice, Bob, Chloé, Driss | OK : 3 inscrit·es + Driss en liste d'attente (rang 1) ; 4 lignes dans `person_names` |
| 7 | Même `registrationId` dans une nouvelle commande ; nom « `   ` » | refusés (« Registration already exists », `bad-request`) |
| 8 | Staff désinscrit Bob | OK : Driss promu (`promotedAt` posé), nom de Bob retiré du registre |
| 8 | Staff corrige « Chloé » → « Chloé B. » | OK |
| 9 | 30 `RecordEntry` (75 personnes) | OK, triées par heure de clic |
| 10 | Rejeu des 30 mêmes ids de commande | OK : 30 `{ ok: true, duplicate: true }`, toujours 30 groupes / 75 personnes |
| 10 | Même `entryId` sous un nouvel id de commande ; entrée cliquée avant le reset | refusés (« Entry already exists », « Entry recorded before the last reset ») |
| 11 | Staff `ErasePersonNames` ; admin `ErasePersonNames` | staff refusé ; admin OK : `person_names` vide, 3 inscriptions sans nom, aucun nom de la répétition dans le journal |
| 11 | Noms dans les anciens événements du journal | **Anomalie C** : 4 anciens `RegistrationAdded` gardent des noms en clair |
| 12 | Admin `ResetModule` fest | OK : 0 activité, 0 entrée ; Crew identique à l'octet près |
| 12 | Rejeu après le reset d'une commande d'entrée déjà stockée ; entrée d'avant le reset jamais envoyée | `duplicate`, rien ne revient ; refusée « Entry recorded before the last reset » |

### Anomalies

**A. Réinitialiser Crew efface aussi les jours du festival et les liens de comptes, sans le dire.**
Étapes : `/admin.html` → saisir les jours → « Réinitialiser Crew » → confirmer. Les jours (`EditionDaysSet` est un événement Crew) et les liens compte ↔ bénévole disparaissent ; tout créneau Crew ou Fest est alors refusé « Indique d'abord les jours du festival. » jusqu'à ce que l'admin les ressaisisse, et chaque staff doit être relié de nouveau. Le message de confirmation dit seulement « Toutes les données Crew seront effacées. ».
Gravité : faible si l'ordre est connu. Recommandation : le jour du déploiement, réinitialiser **d'abord**, saisir les jours **ensuite** ; ajouter au message « Les jours du festival et les liens de comptes aussi. » (S).

**B. Le contrôle d'homonyme de `CreateVolunteer` ne se déclenche jamais** (confirme le point 5 du tri, CA-1).
Étapes : admin `CreateVolunteer { name: 'Camille' }` puis `{ name: 'camille' }` → les deux acquittés `ok: true`, la projection contient « Camille » et « camille ».

**C. Les noms d'avant le registre restent dans le journal de la base de production.**
Étapes : sur la copie, `SELECT payload FROM events WHERE module='fest' AND type='RegistrationAdded'` → 4 événements (lignes 23 à 26) contiennent `"personName":"…"` (4 prénoms de démo). Ni « Effacer les noms » ni le reset Fest ne les touchent (le journal est en ajout seul) ; la projection ne les lit plus, donc rien ne s'affiche, mais ils sont sur le disque et dans les sauvegardes.
Gravité : ce ne sont que des données de démo, mais c'est la base qui part en production. Recommandation : décider avant le déploiement : partir d'une base neuve (les données actuelles sont toutes des démos) plutôt que de réinitialiser l'ancienne ; ou accepter et le noter.

### Remarques sans anomalie

- `admin/ResetModule` rejoué avec le même id ajoute un second reset (5 → 6 événements admin) : comportement documenté dans `AGENTS.md`, sans effet visible.
- Le refus de chevauchement renvoie un texte anglais avec l'id du bénévole ; le client le reconnaît (`ConflictError`) et affiche « … est déjà pris sur un créneau qui chevauche. », à vérifier en démo sur « Mes créneaux ».

## Mesures (Fest, ~2 000 entrées)

Copie neuve, `RecordEntry` envoyés un par un via `CommandDispatcher.handle` (acteur staff), heures de clic croissantes (pire cas du tri par insertion). Machine de dev (8 cœurs), médiane de 15 reconstructions ; deux séries (2 000 puis 5 000 entrées), d'où les fourchettes.

| Entrées | Reconstruction projection | dont lecture SQL + JSON | État diffusé |
|---|---|---|---|
| 0 | 0,1 ms | 0,1 ms | 1 Ko |
| 500 | 2,0 à 2,7 ms | 1,3 ms | 36 Ko |
| 1 000 | 4,8 à 14,7 ms | 1,6 à 4,0 ms | 70 Ko |
| 2 000 | 17 à 25 ms | 3 à 6 ms | 140 Ko |
| 5 000 | 105 ms | 7 ms | 350 Ko |

- Traitement d'une commande : **≈ 19 ms à 500 entrées, ≈ 49 ms à 2 000, ≈ 263 ms à 5 000** (médianes de 20). Une commande fait deux reconstructions (avant, dans le handler ; après, pour diffuser), l'écriture SQLite (≈ 12 ms seule, le coût fixe) et un `JSON.stringify` de l'état.
- Le tri par insertion de `FestProjection.ts` (`insertByClickTime`, copie du tableau à chaque entrée) coûte seul ≈ 21 ms pour 2 000 entrées et ≈ 330 ms pour 10 000 (un `push` : < 1 ms). Il représente l'essentiel de la reconstruction : ≈ 75 % à 2 000 entrées, ≈ 93 % à 5 000.
- Conclusion : à l'échelle d'un festival (quelques milliers de groupes, un clic toutes les quelques secondes), ≈ 50 ms par commande ne se voit pas. Le O(n²) commence à compter vers 5 000 entrées (≈ 0,26 s par commande, et le serveur traite les commandes une par une). Rien à faire avant le festival si l'on attend moins de ~3 000 groupes ; sinon, correctif S (insertion par recherche dichotomique en place, ou tri unique en fin de rejeu).
- À surveiller plutôt : **la taille de l'état diffusé**. Chaque commande Fest renvoie tout l'état (140 Ko à 2 000 entrées) à chaque téléphone connecté ; sur une journée de 2 000 clics, cela fait ≈ 140 Mo reçus par téléphone. Sur une 4G faible, cela peut ralentir l'accueil en fin de journée. Point « Plus tard » (diffuser un delta ou les entrées seules), sauf si la démo montre un ralentissement.

## Réinitialisation de `edition-2024`

Validée sur la copie : après « Réinitialiser Crew » et « Réinitialiser Fest », `edition-2024` n'apparaît plus dans aucune projection, et le premier créneau pris crée un planning `edition-2026`. Les anciens événements restent dans le journal (ajout seul) mais ne sont plus rejoués.
**Tranché le 2026-12-20 (utilisatrice : « oui ») :**
- Anomalie C : la production démarre sur une **base neuve** (fichier `ludinator.db` absent au premier lancement) ; la base actuelle, qui ne contient que des démos, ne part pas en production. Ça règle aussi `edition-2024`.
- Anomalie A : la confirmation de « Réinitialiser Crew » dit maintenant « Toutes les données Crew seront effacées. Les jours du festival et les liens des comptes seront aussi effacés. Cette action est irréversible. ».
- Si une réinitialisation est faite plus tard sur une base en service, l'ordre reste : 1) Réinitialiser Crew, 2) Réinitialiser Fest, 3) saisir les jours du festival, 4) relier les comptes staff.

## Démo manuelle avec l'utilisatrice (10 étapes)

Les étapes 2, 6, 7 et 9 vérifient les correctifs de la phase 3 (points 5, 3, 4 et 7 du tri) : sur le code actuel, elles échouent (homonyme accepté, pas d'« à envoyer » sur la désinscription, pas de confirmation, badge qui clignote).

Prérequis : copie de la base, Keycloak de dev, `make dev` ; un onglet admin, un téléphone (ou onglet) staff, un second onglet staff pour le compteur.

1. **Admin** `/admin.html` : Réinitialiser Crew puis Fest (lire les messages), saisir les jours du festival, relier le compte `staff` à un bénévole. Vérifier que le planning est vide et que les jours sont bien là.
2. **Admin** Crew : créer deux postes et leurs créneaux sur les jours du festival ; créer « Camille » puis « camille » → **l'homonyme doit être refusé**.
3. **Staff** : arrivée sur « Mes créneaux », prendre un créneau, essayer un créneau qui chevauche (refus lisible, en français).
4. **Admin** Fest : une activité, un créneau max 3. **Staff** : inscrire 4 personnes (la 4e en liste d'attente), essayer un homonyme sur le même créneau (question « déjà inscrit·e, l'inscrire quand même ? »), désinscrire une inscrite → la 4e est promue.
5. **Staff** second onglet, compteur d'entrées : 30 groupes ; le premier onglet voit le total bouger.
6. **Hors ligne** (couper le serveur Bun) : 10 groupes, 3 inscriptions, **désinscrire** une personne → la ligne affiche « désinscription à envoyer » ; corriger un nom → « à envoyer ».
7. **Déconnexion avec file en attente** (toujours hors ligne) : se déconnecter → confirmation « N actions pas encore envoyées seront perdues. » ; annuler, rester connecté.
8. Relancer le serveur : la file part, aucun double comptage (40 groupes), désinscription et correction appliquées, aucun faux « Action impossible. ».
9. Laisser un onglet ouvert au-delà de l'expiration du jeton (5 min) : **le badge ne doit pas clignoter « Hors ligne »**. Puis Fréquentation + export CSV.
10. **Admin** : Effacer les noms (les inscriptions restent, sans nom), puis Réinitialiser Fest → entrées et inscriptions vides, Crew intact (créneau pris toujours là).
