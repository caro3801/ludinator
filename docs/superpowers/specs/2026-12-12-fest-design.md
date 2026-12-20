# Fest — Programme, inscriptions, compteur d'entrées et Fréquentation — conception

Date : 2026-12-12. Phase 6 de la refonte (`docs/superpowers/specs/2026-12-10-ux-redesign-design-system-design.md` §4.6, §4.7, §6). Construit sur ce que Crew a établi (`docs/superpowers/specs/2026-12-11-crew-planning-design.md`).

## 1. Intention

Pendant le festival, le staff utilise Fest sur téléphone, dehors : à l'accueil, **une personne compte les entrées** pendant que **l'autre inscrit les gens aux activités** sur le Programme. Il faut que chacun ait son outil immédiatement, que compter ne soit jamais bloqué, et qu'on puisse répondre à quelqu'un qui revient au stand demander « est-ce que je suis pris·e ? ». L'admin prépare les activités en amont, dans le même écran.

Après le festival, la **Fréquentation par heure** sert à anticiper les besoins de l'année suivante (bénévoles, crêpes).

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs**
- Un seul écran Fest dans le design system, sans Bootstrap ni `prompt()`, avec trois vues : **Programme**, **Entrées**, **Fréquentation**.
- Inscriptions avec **liste d'attente** et **montée automatique** quand une place se libère, utilisables **hors ligne**.
- **Un compteur d'entrées unique** (adultes, enfants), partagé en direct, utilisable **hors ligne**, sans sous-compteurs ni familles.
- Fréquentation **par heure et par jour**, avec **export CSV** pour la garder d'une année sur l'autre.
- Configuration des activités et de leurs créneaux par l'admin dans des **panneaux latéraux** depuis le Programme.

**Non-objectifs**
- Historique multi-éditions dans l'app (comparer 2026 et 2027) : plus tard si le besoin se confirme ; le journal d'événements garde tout, on pourra reconstruire.
- Croiser la Fréquentation avec les bénévoles en poste (données Crew) : écarté pour l'instant.
- Prévenir les personnes (SMS, appel) : aucune coordonnée stockée ; la personne revient au stand demander.
- Inscrire un groupe en une fois (« Martin × 3 ») : **un nom = une place** (décision de l'utilisatrice).
- Reprendre les anciennes données (sous-compteurs, familles) : on repart de zéro (§4.10 de la spec de refonte).

**Anti-objectifs (échec même si « ça marche »)**
- Une saisie d'entrée perdue ou bloquée parce que le réseau est mauvais.
- Un écran qui affiche « inscrit·e » à quelqu'un qui est en réalité en attente, sans que le staff puisse le voir.
- Une écriture qui contourne le journal d'événements (CQRS + Event Sourcing obligatoire, `AGENTS.md`).
- Un écran qui sort du design system.
- Des noms de participant·es (souvent des enfants) impossibles à effacer après le festival.

## 3. Constat (code actuel)

- `fest.html` en Bootstrap (CDN), 4 onglets : Entrées, Activités, Créneaux (admin), Programme. Renommage d'activité par `prompt()`.
- `fest.ts` reconstruit les objets du domaine (`Activity.fromJSON`, `EntryLog.fromJSON`) dans le navigateur et exécute les cas d'usage localement avant `ws.send` (validation optimiste). Crew est passé à un modèle de lecture pur (`CrewView`) : Fest doit faire de même.
- Domaine : `Activity { id, name, location, slots }` (lieu seulement à la création) ; `TimeSlot { window: { day, startTime, endTime }, minParticipants, maxParticipants, registrations }` ; `day` en **texte libre** ; `Registration { id, personName (1–100 car.), waitlisted }`.
- **Liste d'attente partielle** : au-delà de `max`, l'inscription est `waitlisted`, mais rien ne fait monter quelqu'un quand une place se libère.
- Pas de suppression ni de modification de créneau d'activité.
- `EntryLog { subCounters: [{ label, batches: [{ adults, children, families, timestamp }] }] }`, commandes `AddSubCounter`, `RemoveSubCounter`, `RecordSubCounterEntries`, `UpdateSubCounterBatch`, `DeleteSubCounterBatch`.
- Les événements Fest actuels portent l'**état complet** de l'activité ou du journal d'entrées en payload ; la projection remplace l'agrégat.
- Permissions actuelles : activités admin ; inscriptions et entrées admin + staff (`src/server/auth/domain/permissions.ts`).
- Les **jours du festival** (dates) vivent dans l'état **Crew** (`editionDays`, commande `SetEditionDays`, Admin › Édition), avec l'invariant « créneaux seulement sur les jours du festival » côté Crew.
- La réinitialisation d'un module (`admin/ResetModule`) est un événement ; `EventStore` ne rejoue que les événements après la dernière réinitialisation du module.

## 4. Approches étudiées

- **A. ✅ Même schéma que Crew** (choix validé) : un écran Fest unique avec sélecteur « Programme · Entrées · Fréquentation », l'admin configure dans des panneaux latéraux ouverts depuis le Programme, modèle de lecture pur côté client, serveur garant des règles. Réutilise panneaux, filtres, refus traduits, toasts.
- **B. Configuration dans Admin › Activités**, Fest réservé à l'usage pendant le festival : écrans plus simples, mais allers-retours pour l'admin et incohérent avec Crew. Écartée.
- **C. Compteur d'abord** : le plus critique le jour J, mais la Fréquentation arrive après et le programme reste plus longtemps en Bootstrap. Écartée.

**Inscriptions hors ligne** — A ✅ hors ligne permis avec liste d'attente et montée automatique (choix validé) ; B en ligne seulement avec « Complet » strict, écartée (le réseau dehors n'est pas garanti).

**Effacer les noms après le festival** (exigence de l'utilisatrice) — le journal d'événements ne supprime jamais rien, donc un nom écrit dans un événement y reste pour toujours.
- A. ✅ **Noms hors du journal** : les événements d'inscription ne portent que l'identifiant de l'inscription ; les noms vivent dans un registre à part (table SQLite dédiée, clé = identifiant d'inscription), que la projection joint pour l'affichage. Effacer = une commande admin qui produit un événement (`PersonNamesErased`) **et** vide ce registre. Le journal reste intact et rejouable ; les noms effacés s'affichent « Nom effacé ».
- B. Chiffrement des noms dans les événements avec une clé par édition, effacement = destruction de la clé (« crypto-shredding ») : le journal garde tout mais illisible ; plus complexe à tester et à expliquer. Écartée.
- C. Accepter que les noms restent : écartée par l'utilisatrice.

**Garder la Fréquentation d'une année sur l'autre** — A export CSV, B historique dans l'app, ✅ **C : A maintenant, B plus tard si besoin** (choix validé).

## 5. Décisions

### 5.1 Navigation Fest
- Un écran Fest, sélecteur `ds-segmented` « Programme · Entrées · Fréquentation ».
- **Chaque appareil retrouve la dernière vue utilisée** (mémorisée localement, par appareil) : le téléphone du compteur retombe sur Entrées, celui des inscriptions sur Programme, même après rechargement ou reconnexion. Première visite : Programme.
- Le sélecteur reste toujours visible en haut pour dépanner d'un geste.
- Staff et admin voient les trois vues ; seul l'admin voit les boutons de configuration.

### 5.2 Programme et inscriptions (staff et admin)
- Liste chronologique des créneaux d'activités, groupés par jour du festival (puces de jours comme le Planning Crew), chaque ligne : heure, nom de l'activité, lieu, **remplissage** « 12 / 20 » (sans max : « 12 inscrit·es »), puis « **Complet** » quand le max est atteint et « **Complet · 2 en attente** » quand il y a une liste d'attente.
- Bouton **Inscrire** sur chaque créneau : ouvre un champ nom **sous le créneau** (plus de carte flottante). Il reste actif quand c'est complet : l'inscription part alors **en attente**, et l'écran le dit (« Léa est en liste d'attente, 2e »).
- La liste des personnes d'un créneau se déplie sous le créneau ; chaque personne affiche son **état** : « inscrit·e », « en attente (2e) », ou « **monté·e de la liste d'attente à 15:10** ». Actions par personne : corriger le nom, désinscrire (toast « Annuler »).
- **Recherche par nom** dans le Programme : trouve une personne dans tous les créneaux et montre son état — c'est le geste « est-ce que je suis pris·e ? » quand quelqu'un revient au stand.
- **Montée automatique** : quand une personne inscrite se désinscrit (ou que l'admin augmente le max), la première personne en attente devient inscrite ; c'est enregistré dans le journal (pas un simple recalcul à l'affichage), avec l'heure.
- **Hors ligne** : l'inscription part dans la file d'attente (`ws.send`) ; tant qu'elle n'est pas acceptée, la ligne est marquée « à envoyer ». Quand le serveur l'accepte en **liste d'attente** alors que l'écran local la voyait inscrite, un toast le signale (« Léa est en liste d'attente (2e) pour Tournoi 15:00 »).
- Créneaux **passés** estompés (classe du design system ajoutée au plan 3 Crew), mais **toujours ouverts** : les activités se décalent dans la réalité, on peut inscrire, désinscrire et la liste d'attente monte même après l'heure de fin (décision de l'utilisatrice).
- **Un nom = une place** : pour une famille de 3 enfants, on tape 3 noms (décision de l'utilisatrice).
- **Rang d'attente = ordre d'arrivée au serveur** : une inscription faite hors ligne et synchronisée plus tard passe derrière celles arrivées entre-temps ; personne d'affiché·e « inscrit·e » n'est jamais rétrogradé·e.
- **Homonymes acceptés** (deux Léa différentes existent), mais l'écran prévient avant d'envoyer : « Léa est déjà inscrit·e sur ce créneau, l'inscrire quand même ? ».
- **« Annuler » après une désinscription** réinscrit la personne avec les mêmes contrôles (même règle que « Mes créneaux ») : si quelqu'un est monté entre-temps, elle passe en attente.

### 5.3 Configuration des activités (admin)
- Depuis le Programme : bouton « Nouvelle activité » et, sur chaque activité, « Modifier » qui ouvre un **panneau latéral** (`ds-drawer`, comme le panneau Poste du Planning).
- Panneau activité : nom, lieu (modifiable), liste de ses créneaux ; ajouter, modifier, supprimer un créneau ; supprimer l'activité.
- Créneau : **jour** (liste des jours du festival uniquement), début, fin, **max** (facultatif), **min** (facultatif, conservé : « il manque N » en avertissement).
- **Invariant jours du festival** (même règle que Crew §5.4) : un créneau Fest ne peut être que sur un jour du festival ; sans jour configuré, création refusée avec « Indique d'abord les jours du festival. ». Les jours du festival restent ceux d'Admin › Édition (mêmes jours pour Crew et Fest).
- Modifier le jour ou les heures d'un créneau qui a des inscrit·es est permis, avec l'avertissement « N inscrit·es, M en attente ne seront pas prévenu·es » (la partie « en attente » omise s'il n'y en a pas). Retirer le max fait monter toute la liste d'attente en une fois.
- **Jours partagés avec Crew** : Fest stocke le jour comme Crew (nom du jour, « samedi ») et la date vient des jours du festival. Retirer un jour du festival qui porte encore des créneaux Fest est refusé, comme pour Crew (« Ce jour a encore N créneaux… ») : le serveur donne à chaque gestionnaire de commandes un accès en lecture aux jours du festival et aux créneaux de l'autre module. Après une réinitialisation de Crew (jours vidés), les créneaux Fest existants s'affichent sous leur nom de jour, sans date (rejeu tolérant, comme Crew).
- Supprimer un créneau ou une activité qui a des inscriptions : suppression différée avec toast « Annuler » (même règle que les suppressions du Planning Crew), le toast dit combien d'inscriptions disparaissent.

### 5.4 Compteur d'entrées (staff et admin)
- **Un seul compteur** partagé par toute l'accueil, mis à jour en direct.
- Une saisie = un groupe : **Adultes** et **Enfants** avec gros boutons −/+ (≥ 52 px), défaut 1 adulte / 0 enfant, bouton « **Valider l'entrée · N pers.** » puis remise à zéro. Un groupe a au moins 1 personne.
- Totaux en haut : **Total**, **Adultes**, **Enfants**.
- Après validation, toast « **Annuler** ».
- Liste des **3 dernières saisies de l'accueil** (toutes personnes confondues, n'importe qui peut corriger le groupe de l'autre) avec « **Modifier** » (adultes, enfants) et suppression.
- **Hors ligne** : la saisie part dans la file d'attente ; l'heure enregistrée est celle **du clic**, pas celle de l'arrivée au serveur ; les totaux affichés incluent les saisies en attente d'envoi.
- **Heure du clic contrôlée** : d'abord, une saisie dont l'heure du téléphone est **antérieure à la dernière réinitialisation de Fest** (une répétition restée dans la file d'un téléphone, même depuis plus de 12 heures) est refusée — elle appartient à une autre édition ; ensuite seulement, une heure dans le futur (téléphone mal réglé, au-delà de 5 minutes) ou très ancienne (plus de 12 heures dans le passé) est remplacée par l'heure du serveur (décision du 2026-12-20). Conséquence acceptée : après une réinitialisation, une heure de 1970 est refusée ; sans réinitialisation, elle compte à l'heure du serveur.
- Le domaine est simplifié : plus de sous-compteurs ni de familles.

```
┌ Entrées ─────────────── Total 342 ┐
│ Adultes 251        Enfants 91     │
│ Adultes    [ − ]   1   [ + ]      │
│ Enfants    [ − ]   0   [ + ]      │
│ [ Valider l'entrée · 1 pers. ]    │
│ 14:32  2 ad. 1 enf.   Modifier    │
│ 14:31  1 ad.          Modifier    │
└───────────────────────────────────┘
```

### 5.5 Fréquentation
- **Par heure**, jour par jour (un onglet ou une puce par jour du festival) : histogramme adultes / enfants empilés, et **tableau** dessous (heure, adultes, enfants, total) — le tableau rend l'information accessible sans le graphique.
- Une entrée compte dans la date et l'heure locales de son clic (14:32 → 14 h–15 h). Les entrées après minuit ou hors des jours du festival restent visibles sous leur propre date et figurent dans le CSV : rien ne disparaît.
- Bouton « **Télécharger (CSV)** » : une ligne par jour et par heure (date, heure, adultes, enfants, total), de la première à la dernière heure avec des entrées de chaque jour, **heures creuses incluses à 0** (plus facile à lire, décision de l'utilisatrice).
- Visible par le staff et l'admin.

### 5.6 Données existantes
- On repart de zéro : avant le festival, l'admin réinitialise Fest (Admin). Le nouveau code n'a pas à relire les anciens événements de sous-compteurs ou de familles (ils sont avant la réinitialisation ; si un ancien événement est rejoué, il est ignoré sans casser l'état).

### 5.6 ter Réinitialisation sans effacement (décision de l'utilisatrice, 2026-12-13)
- Constat : `ResetModule` supprimait physiquement les événements du module (`DELETE FROM events WHERE module = ?`), contrairement à `AGENTS.md`, ce qui aurait perdu la Fréquentation de l'édition précédente.
- Décision : la réinitialisation (Crew et Fest) **n'efface plus rien** ; elle ajoute seulement l'événement `ModuleResetInitiated`, et le rejeu ignore déjà ce qui précède la dernière réinitialisation. Le journal est vraiment « jamais supprimé », et reconstruire une édition passée reste possible (§4, option C).
- La réinitialisation de Fest vide aussi le registre des noms (§5.6 bis). Les anciens événements Fest de test, qui contiennent des noms, restent cachés dans la base.

### 5.6 bis Effacement des noms (admin)
- Dans Admin, une action « **Effacer les noms des participant·es** » (confirmation explicite, irréversible, envoyée par `sendNow`, jamais mise en file hors ligne, comme la réinitialisation).
- Effet : le registre des noms est vidé ; un événement `PersonNamesErased` est ajouté au journal ; partout où un nom s'affichait, on lit « Nom effacé ». Les comptes (inscrit·es, en attente) restent justes.
- La réinitialisation de Fest avant l'édition suivante efface aussi les noms.
- Les noms ne figurent jamais dans les événements ; la file hors ligne du téléphone (localStorage) les contient seulement jusqu'à l'envoi.

### 5.7 Commandes et événements (CQRS + ES)
Chaque commande produit un événement ; la projection Fest est reconstruite par rejeu.

| Commande | Rôles | Effet |
|---|---|---|
| CreateActivity, UpdateActivityName, UpdateActivityLocation, DeleteActivity | admin | activité |
| AddSlotToActivity, UpdateSlotInActivity, RemoveSlotFromActivity | admin | créneau (jours du festival ; baisser le max sous le nombre d'inscrit·es est refusé ; l'augmenter fait monter des personnes en attente) |
| RegisterToActivity | admin, staff | inscrite si place, sinon en attente (rang = ordre d'arrivée) ; le nom va au registre des noms, pas dans l'événement |
| CancelRegistration | admin, staff | retire ; si c'était une inscrite, la première en attente monte (heure enregistrée) |
| UpdateRegistration | admin, staff | corrige le nom (registre des noms) |
| ErasePersonNames | admin | vide le registre des noms ; événement `PersonNamesErased` |
| RecordEntry | admin, staff | `{ entryId, adults, children, recordedAt }` (heure du clic ; futur → heure serveur ; avant la dernière réinitialisation → refusée) |
| CorrectEntry | admin, staff | nouveaux adultes / enfants d'une saisie |
| DeleteEntry | admin, staff | supprime une saisie |

Les commandes de sous-compteurs (`AddSubCounter`, `RemoveSubCounter`, `RecordSubCounterEntries`, `UpdateSubCounterBatch`, `DeleteSubCounterBatch`) disparaissent, ainsi que leurs entrées dans `PERMISSIONS` (refus par défaut ensuite).

### 5.8 Plans de réalisation (dans cet ordre)
1. **Programme, inscriptions et configuration des activités** : navigation Fest, modèle de lecture, Programme, inscriptions avec liste d'attente et montée, recherche, registre des noms et leur effacement, panneaux admin, invariant jours du festival. Entre le plan 1 et le plan 2, l'ancien compteur (Bootstrap) reste accessible sous « Entrées » ; « Fréquentation » montre l'ancien graphique jusqu'au plan 3.
2. **Compteur d'entrées** : nouveau domaine d'entrées, vue Entrées, hors ligne ; le script JS Bootstrap disparaît dès le plan 1 ; le `<link>` CSS Bootstrap reste jusqu'à la fin du plan 3, car l'ancien graphique de Fréquentation en dépend.
3. **Fréquentation** : vue par heure, tableau, export CSV.

Chaque plan se termine par une démo et une relecture, comme pour Crew.

## 6. Contraintes
- `AGENTS.md` : TDD strict, architecture hexagonale, CQRS + Event Sourcing (commande → événement → projection, journal jamais modifié), jamais hors du design system.
- WCAG 2.2 AA, cibles ≥ 44 px (≥ 52 px pour le compteur), deux thèmes, axe sans violation sur chaque nouvel écran.
- Textes en français, tutoiement, formes inclusives « ·e ».
- Le serveur vérifie le rôle de chaque commande (refus par défaut) et valide les payloads du staff.

## 7. Laissé au constructeur
- Forme exacte des événements (instantané complet de l'agrégat comme aujourd'hui, ou événements fins), tant que la projection se rejoue **et qu'aucun nom n'y figure**.
- Marge exacte au-delà de laquelle une heure de clic est « dans le futur ».
- Composant d'histogramme (dans le design system, contrastes testés).
- Clé de stockage local de la dernière vue.
- Disposition exacte du Programme sur ordinateur.

## 8. Choix faits par le concepteur (à vérifier)
- Noms hors du journal, dans un registre à part effaçable (§4, approche A) ; action admin « Effacer les noms » ; la réinitialisation de Fest efface aussi les noms.
- Rang d'attente = ordre d'arrivée au serveur ; personne n'est jamais rétrogradé·e.
- Homonymes acceptés avec avertissement avant envoi.
- « Annuler » une désinscription = réinscription avec les mêmes contrôles.
- Modifier un créneau avec inscrit·es : permis avec avertissement ; retirer le max fait monter toute la liste.
- Retirer un jour du festival qui porte des créneaux Fest est refusé ; jour stocké comme Crew.
- Saisie d'entrée : heure future → heure serveur ; antérieure à la dernière réinitialisation → refusée.
- Fréquentation : entrées hors jours du festival visibles sous leur date et dans le CSV.
- Entre les plans, l'ancien compteur et l'ancien graphique restent accessibles.
- Mêmes jours du festival pour Crew et Fest, et même invariant « créneaux seulement sur les jours du festival ».
- L'état de chaque personne visible (« inscrit·e », « en attente (2e) », « monté·e … à 15:10 ») et une recherche par nom dans le Programme.
- Augmenter le max fait monter des personnes en attente ; le baisser sous le nombre d'inscrit·es est refusé.
- Le min participants est conservé (facultatif, avertissement « il manque N »).
- Suppression d'un créneau ou d'une activité avec inscriptions : différée avec « Annuler ».
- Les totaux du compteur incluent les saisies pas encore envoyées.
- Une saisie d'entrée compte au moins 1 personne.
- Fréquentation : groupement par heure locale du clic ; CSV de la première à la dernière heure de chaque jour, heures creuses à 0 (décision de l'utilisatrice).
