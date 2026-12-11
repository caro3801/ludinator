# Crew — Planning, présence, comptes et « Mes créneaux » — conception

Date : 2026-12-11 · Phase 5 de la refonte (`2026-12-10-ux-redesign-design-system-design.md`, §4.5 et §6).
Ce document précise et **remplace** §4.5 de la spec de refonte ; il amende §4.2 (lien compte ↔ bénévole, matrice des droits).

## 1. Intention

Avant le festival, l'admin doit monter le planning de dizaines de bénévoles sans se perdre entre cinq onglets : voir d'un coup d'œil ce qui manque, combler les trous avec les bonnes personnes (celles qui sont là ce jour-là et qui en ont le moins fait), et saisir 40 bénévoles d'un coup.
Pendant le festival, un bénévole sur son téléphone, dehors, doit savoir en une seconde où il doit être, quand, et avec qui ; et pouvoir ajuster lui-même sa présence ou son créneau sans passer par l'admin.

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs**
- Un seul écran **Planning** pour l'admin, où chaque élément (poste, bénévole, créneau) est le point d'entrée de sa propre édition (§4.4 de la spec).
- Affecter en deux appuis la bonne personne, avec l'équité (heures déjà faites) et la présence en tête.
- Une notion de **présence** par jour, saisie par le bénévole lui-même.
- **« Mes créneaux »** : l'écran d'arrivée du staff, utile le jour J.
- Le staff gère lui-même **ses** créneaux (prendre, changer, se retirer), avec contrôle serveur.
- Les comptes : inscription libre ou création par l'admin, validation et lien au bénévole depuis la page Admin de Ludinator.

**Non-objectifs**
- Pas de grille horaire (vue calendrier). Le « Déroulé » la remplace.
- Pas d'import CSV (plus tard). Pas de besoin variable dans le temps : le minimum est **par poste**, identique pour tous ses créneaux.
- Pas de notifications (e-mail, push), pas de messagerie, pas de contact responsable.
- Pas de maximum par créneau.

**Anti-objectifs** (échec même si ça « marche »)
- La présence devient une règle bloquante : c'est une **indication**, l'admin peut toujours forcer.
- Un staff peut agir sur le créneau d'un autre.
- Une écriture qui contourne le journal d'événements (CQRS + Event Sourcing obligatoire, `AGENTS.md`).
- Un écran qui sort du design system.

## 3. Constat

- Crew a 5 sous-onglets : Bénévoles, Postes, Planning, Agenda, Statistiques, en Bootstrap (`src/crew/adapters/ui/Crew*.ts`), avec des formulaires séparés (`CrewAssignForm`, `CrewAddSlotForm`, `CrewCopySlotsForm`…).
- **Le non-chevauchement n'est pas appliqué aujourd'hui** : `Schedule.assign()` accepte un chevauchement, `ConflictError` n'est jamais levée ; les conflits sont seulement signalés après coup (`getConflicts()`). Chaque affectation garde aussi sa propre copie de la fenêtre horaire, qui n'est pas mise à jour quand le créneau change.
- Domaine : `Volunteer { id, name }` ; `Post { id, name, minVolunteers ≥ 1, slots }` ; `TimeWindow { day, startTime, endTime }` où `day` est un **texte libre** mis en minuscules (« samedi ») et `startTime < endTime` (pas de créneau qui passe minuit) ; `Schedule` avec la règle de non-chevauchement.
- Commandes existantes (`CrewCommandHandler`) : Create/UpdateName/Delete pour Volunteer et Post, Add/Remove/UpdateSlot, Assign/UnassignVolunteer, CopySlotsToPost.
- Branche `ux-keycloak` (phase 4, en cours) : rôles `admin` / `staff`, identité vérifiée par connexion WebSocket, contrôle du rôle par commande (`permissions.ts`), `CurrentUser { id, name, role, volunteerId? }` côté client, `volunteerId` encore jamais rempli.

## 4. Approches étudiées

**Découpage** — un seul gros plan Crew, ou trois plans livrables séparément. ✅ **Trois plans** (choix validé) : chacun se démontre seul, relectures plus courtes, démo plus tôt.

**Présentation du Planning (vue Postes)** — maquette `planning-layout`
- A. Créneaux à plat par jour, une carte par créneau.
- B. ✅ **Groupés par poste** : un bloc par poste (en-tête : nom, minimum), ses créneaux dessous. Retenue : le poste est le point d'entrée de son édition, et l'admin pense « le bar a besoin de monde ».

**Où s'ouvre « + Affecter »** — maquette `affect-picker`
- A. Liste dépliée sous le créneau (garde le contexte, allonge la page).
- B. ✅ **Panneau** (`ds-drawer`, plein écran sur téléphone, à droite sur ordinateur), **avec la section « Indisponibles » repliée comme dans A**.

**Validation des comptes** — console Keycloak (rien à coder, peu pratique pour 40 personnes) ou ✅ **page Admin de Ludinator** (un compte technique Keycloak côté serveur).

**Changement de créneau par le staff** — demande à valider par l'admin, ou ✅ **immédiat**.

## 5. Décisions

### 5.1 Navigation Crew
- Crew n'a plus que deux sous-onglets : **Planning** et **Statistiques**. Bénévoles, Postes et Agenda disparaissent ; leurs fonctions vivent dans les vues du Planning.
- Le staff arrive sur **« Mes créneaux »** (§5.7) ; il voit aussi le Planning en lecture seule.

### 5.2 Écran Planning
- Trois vues, en `ds-segmented` : **Postes** · **Bénévoles** · **Déroulé**.
- Filtres communs aux trois vues :
  - puces de **jours** (les jours du festival, §5.4) ;
  - **« À compléter (N) »** : ne garder que les créneaux sous le minimum ; **actif par défaut pour l'admin** ; N = nombre de créneaux concernés dans les jours sélectionnés ;
  - **recherche** (nom de poste ou de bénévole).
- État d'un créneau : « ⚠ 1 / 3 » (sous le minimum) ou « ✓ 3 / 3 » (atteint ou dépassé), via `ds-status`.

**Vue Postes** (par défaut)
```
[ Postes | Bénévoles | Déroulé ]   (Ven)(Sam✓)(Dim)  [⚠ À compléter (5)]
┌ Bar ›                          min 3 ┐  ← appui : panneau du poste
│ 18:00–20:00  Léa        ⚠ 1/3  + Affecter │
│ 20:00–22:00  Tom, Inès  ⚠ 2/3  + Affecter │
└──────────────────────────────────────┘
┌ Parking ›                      min 2 ┐
│ Aucun créneau                         │
└──────────────────────────────────────┘
+ Nouveau poste
```
- Un poste sans créneau reste visible avec « Aucun créneau » (même filtre « À compléter » actif). Liste vide : état vide avec « + Nouveau poste ».
- **Panneau du poste** : nom, minimum, **lieu** (texte libre, facultatif), créneaux (ajouter — le jour du dernier créneau ajouté est présélectionné —, modifier, supprimer), « Copier les créneaux de… » (depuis un autre poste). Supprimer le poste → toast « Annuler » (§4.4).
- « + Nouveau poste » en fin de liste ouvre le panneau d'un poste vierge.

**Vue Bénévoles**
- Une ligne par bénévole : nom, heures affectées, présence résumée (« Sam, Dim 10–18 »). Un appui ouvre le **panneau du bénévole** : nom, **présence** par jour, ses créneaux (avec « Retirer »), total d'heures. Lien au compte affiché si présent (lecture seule ici ; il se gère dans Admin).
- **Ajout** en fin de liste :
  - **à la chaîne** : un champ nom ; Entrée crée et vide le champ, le focus reste ;
  - **liste collée** : une zone de texte, un nom par ligne, avec aperçu avant validation (« 40 nouveaux, 2 déjà présents, 1 ligne vide »). « Déjà présent » = même nom après normalisation (espaces superflus retirés, casse et accents ignorés). Seuls les nouveaux sont créés.

**Vue Déroulé** (le « programme » à plat, ex-Agenda)
- Par jour puis par heure de début : poste, horaire, lieu, qui. Lecture seule ; un appui sur un créneau ouvre le panneau d'affectation (admin).

### 5.3 Panneau « Affecter »
```
Affecter · Bar 18:00–20:00                      ✕
Samedi · déjà là : Léa · il manque 2
🔍 Rechercher un bénévole…
DISPONIBLES (4)
  Tom                                  2 h
  Inès                                 4 h
  Karim                              6 h 30
▸ Indisponibles (3)
  (déplié) Zoé  — absente samedi   → affecter quand même
           Paul — 14:00–17:00 seulement → affecter quand même
           Max  — occupé : Accueil 18:00–22:00 (grisé, impossible)
```
- **Disponibles** : présents sur toute la durée du créneau (§5.4) et sans chevauchement ; triés par **heures déjà affectées** croissantes (puis par nom), heures affichées.
- **« ▸ Indisponibles (N) »**, replié :
  - absents ou présents seulement en partie : affectables **en forçant**, avec la raison affichée et un avertissement ;
  - occupés sur un créneau qui chevauche : **grisés, non affectables** (règle du domaine), avec le créneau en cause.
- Un appui sur un nom **affecte immédiatement**, toast « Annuler » (qui désaffecte). Le panneau **reste ouvert tant qu'il manque quelqu'un** ; il se ferme seul quand le minimum est atteint.
- La liste « déjà là » permet de retirer quelqu'un (toast « Annuler »).

### 5.4 Présence (nouveau concept du domaine)
- **Jours du festival** : l'admin les indique dans la **configuration de l'édition** (décision validée), avec leur date réelle — par exemple « samedi 4 juillet 2026 », « dimanche 5 juillet 2026 » (le festival a lieu principalement le samedi et le dimanche). C'est ce qui donne l'heure réelle à « Mes créneaux » (« Dans 20 min », « En cours », créneaux passés).
  - Saisie : page Admin, section « Édition » (liste de dates, ajout / retrait). Commande `SetEditionDays { dates: string[] }` (dates ISO `AAAA-MM-JJ`), événement `EditionDaysSet`, admin uniquement.
  - *Choix du concepteur* : les créneaux gardent leur `day` texte (le nom du jour en minuscules, « samedi »), dérivé de la date choisie ; l'édition fait la correspondance nom → date. Le champ jour d'un créneau devient un choix parmi les jours configurés (plus de saisie libre). Aucune conversion des créneaux existants.
  - Ordre des jours (puces, Déroulé) = ordre des dates.
  - Tant qu'aucun jour n'est configuré : les jours affichés sont ceux des créneaux existants (données anciennes) ; « Mes créneaux » montre la liste sans « Dans… » ni « En cours », et l'admin voit un `ds-notice` « Indique les jours du festival » avec un lien vers la section Édition.
  - **Invariant (décision validée par l'utilisateur, 2026-12-11) : les jours du festival sont obligatoires pour les créneaux ; il n'y a plus de créneau hors festival.** Le signalement « jour hors festival » est remplacé par cet invariant, appliqué côté serveur dans les cas d'usage :
    - `AddSlotToPost` et `UpdateSlotInPost` refusent un jour qui n'est pas le nom d'un jour configuré (« Ce jour ne fait pas partie du festival. »), et tout créneau tant qu'aucun jour n'est configuré (« Indique d'abord les jours du festival. ») ;
    - `CopySlotsToPost` refuse, sans rien copier, si un créneau copié est sur un jour hors festival (données anciennes) ;
    - `SetEditionDays` refuse de retirer un jour qui porte encore des créneaux (« Ce jour a encore N créneaux : supprime-les ou déplace-les d'abord. ») ;
    - le rejeu des événements reste tolérant (un événement passé n'est jamais modifié) : un créneau ancien hors festival reste lisible ;
    - dans le panneau Poste, « Jour » est toujours une liste des jours du festival ; sans jour configuré, un `ds-notice--info` avec le lien « Configurer l'édition » remplace le formulaire de créneau.
- Pour chaque bénévole et chaque jour : **absent**, **toute la journée** (défaut), ou **une plage** `de HH:MM à HH:MM` (début < fin).
- Un jour sans saisie = **toute la journée**. Un nouveau jour de festival hérite donc du défaut.
- La présence est une **indication** : elle classe et avertit, elle ne bloque jamais une affectation.
- « Disponible pour un créneau » = jour non absent, et créneau inclus dans la plage (ou journée entière).
- Saisie : le bénévole pour lui-même (« Ma présence › Modifier »), l'admin pour n'importe qui (panneau du bénévole). Même panneau de présence : une ligne par jour, `ds-segmented` Absent · Toute la journée · De… à…, deux champs heure si plage.

### 5.5 Lieu d'un poste
- Champ facultatif `location` sur le poste (texte libre, ex. « Grande tente, côté scène »), vide par défaut. Affiché dans « Mes créneaux » et le Déroulé. Un seul lieu par poste.

### 5.6 Comptes et lien compte ↔ bénévole
- **Inscription libre** ouverte dans le realm Keycloak, et l'admin peut aussi créer des comptes. Un compte inscrit seul n'a aucun rôle : il voit « Accès en attente » (écran de la phase 4).
- **Page Admin de Ludinator**, section « Comptes en attente » : les comptes sans rôle, avec pour chacun « Donner l'accès staff ». Le lien au bénévole se fait dans la foulée (décision validée — certains bénévoles n'auront pas de compte, donc compte et bénévole restent distincts) :
  - si un bénévole **non lié** porte le même nom que le compte Keycloak (nom normalisé, comme pour la liste collée), il est **présélectionné** : l'admin confirme d'un clic, ou en choisit un autre ;
  - sinon, « Donner l'accès staff » **crée le bénévole** avec le nom Keycloak et le lie (`CreateVolunteer` puis `LinkAccount`) ; l'admin peut aussi choisir un bénévole existant dans la liste des non liés (avec recherche) ;
  - un bénévole sans compte reste un bénévole normal (affectable, présence saisie par l'admin). Une section « Comptes » liste aussi les comptes staff/admin et leur bénévole lié, lien modifiable ou retirable.
- Le serveur parle à Keycloak via un **compte technique** (client confidentiel `ludinator-admin` en *client credentials*, rôles `realm-management` : `view-realm`, `view-users`, `manage-users` ; `manage-users` est large : en production, le secret ne doit pas être dans le dépôt), derrière un port `UserDirectory` (lister les comptes, donner le rôle staff), avec un adaptateur factice pour les tests.
- Le **lien** compte ↔ bénévole est un fait du domaine Crew, event-sourcé : `AccountLinked { accountId (sub), volunteerId }`, `AccountUnlinked`. Un bénévole a au plus un compte, un compte au plus un bénévole. Supprimer un bénévole défait son lien.
- Le serveur résout `volunteerId` de la connexion à partir de cette projection (à chaque commande, pas seulement à l'authentification, pour qu'un lien fait en cours de session prenne effet). Le client l'obtient dans `CurrentUser.volunteerId`.
- *Choix du concepteur* : **seul l'admin crée le lien** ; l'auto-désignation à la première ouverture de « Mes créneaux » (§4.2 de la spec) est abandonnée, car le staff peut maintenant modifier « ses » créneaux : se déclarer quelqu'un d'autre permettrait d'agir à sa place. Un staff sans lien voit dans « Mes créneaux » un message « Ton compte n'est pas encore relié à un bénévole » (`ds-notice` info).

### 5.7 « Mes créneaux » (staff ; un admin lié y a aussi accès)
```
Bonjour Léa                        Édition 2026
┌ DANS 20 MIN ─────────────────────────┐
│ Bar · 18:00–20:00                     │
│ 📍 Grande tente, côté scène            │
│ Avec Tom, Inès                         │
│ [Changer] [Me retirer]                 │
└───────────────────────────────────────┘
Samedi
  Accueil · 14:00–16:00          (passé, estompé)
  Bar · 18:00–20:00               Grande tente
Dimanche
  Bar · 12:00–14:00               Grande tente
Créneaux à pourvoir (3) ›
Ma présence  Ven absent · Sam toute la journée · Dim 10–18   Modifier ›
```
1. **Prochain créneau en grand** : « Dans 20 min » / « Dans 2 h » / « Demain 12:00 », ou « En cours · jusqu'à 20:00 » pendant le créneau ; poste, lieu, collègues du même créneau. Rien à venir : « Plus de créneau prévu ».
2. **La liste de ses créneaux**, groupée par jour ; les créneaux passés estompés.
3. **« Ma présence › Modifier »** ouvre le panneau de présence (§5.4).
- **Actions du staff, sur ses propres créneaux, effet immédiat** :
  - **Changer** : propose les créneaux **à pourvoir** (sous le minimum) où il est disponible et sans chevauchement, ceux du même jour d'abord ; un appui le déplace en **une seule commande atomique** (quitter + prendre, jamais « nulle part » entre les deux).
  - **Me retirer** : il quitte le créneau sans en prendre un autre ; le créneau réapparaît dans « À compléter ». Toast « Annuler ».
  - **« Créneaux à pourvoir » › « Je prends »** : prendre un créneau en plus (sous le minimum, sans chevauchement).
- Le serveur vérifie pour ces commandes : le bénévole visé est **celui lié au compte**, pas de chevauchement, et (pour prendre / changer) le créneau cible est **sous le minimum**. La présence n'est pas vérifiée (indication).
- **Aucune limite de temps** (décision validée) : se retirer ou changer reste possible à tout moment, même pendant le créneau. C'est un festival de bénévoles : on fait confiance.
- **En ligne seulement** (décision validée) : « Je prends », « Changer » et « Me retirer » ne passent jamais par la file hors ligne. Sans connexion, ces boutons sont désactivés et l'écran affiche « Hors ligne : reconnecte-toi pour modifier tes créneaux » ; la liste reste lisible (dernier état reçu). Ce qui est à l'écran est toujours vrai.
- *Choix du concepteur* : « Annuler » après « Me retirer » reprend le même créneau avec les mêmes contrôles. Si quelqu'un l'a complété entre-temps, le toast dit « Ce créneau est maintenant complet ».
- *Choix du concepteur* : « Changer » sans créneau possible affiche « Aucun créneau à pourvoir sans chevauchement pour l'instant ».

### 5.8 Non-chevauchement appliqué (invariant clé d'`AGENTS.md`)
- Le domaine **refuse** une affectation qui chevauche une autre affectation du même bénévole (`ConflictError`), pour l'admin comme pour le staff, et pour `UpdateSlotInPost` qui créerait un chevauchement pour un bénévole déjà affecté. *Choix du concepteur* : `CopySlotsToPost` ne copie pas les affectations, il n'est donc pas concerné.
- La fenêtre horaire d'une affectation est **lue depuis le créneau**, pas copiée : modifier un créneau met à jour les contrôles.
- Rejeu des anciens journaux : les événements sont des faits, ils se rejouent tels quels ; les chevauchements déjà présents restent signalés à l'écran (« ⚠ Conflit ») jusqu'à correction par l'admin.
- Ce travail ouvre le plan 2.

### 5.9 Commandes et événements (CQRS + ES)
Toutes dans le module `crew`, test d'abord, case du handler et de la projection à chaque fois. Noms indicatifs ; le constructeur peut les ajuster.

| Commande | Événement | Droits |
|---|---|---|
| `SetEditionDays { dates }` | `EditionDaysSet` | admin |
| `UpdatePostLocation { postId, location }` | `PostLocationUpdated` | admin |
| `SetVolunteerPresence { volunteerId, day, presence }` (`absent` \| `allDay` \| `{ from, to }`) | `VolunteerPresenceSet` | admin ; staff si `volunteerId` = le sien |
| `LinkAccount { accountId, volunteerId }` / `UnlinkAccount { accountId }` | `AccountLinked` / `AccountUnlinked` | admin |
| `TakeSlot { slotId }` | `VolunteerAssigned` (existant) | staff lié, pour lui-même |
| `LeaveSlot { slotId }` | `VolunteerUnassigned` (existant) | staff lié, pour lui-même |
| `MoveToSlot { fromSlotId, toSlotId }` | `VolunteerMoved { volunteerId, fromSlotId, toSlotId }` | staff lié, pour lui-même |

- Les commandes du staff ne portent pas de `volunteerId` : le serveur le prend dans l'identité de la connexion. Sans lien → `forbidden`.
- L'ajout en lot = une commande `CreateVolunteer` par nom ; l'idempotence vient de l'`id` de commande (devenu id d'événement), les ids de bénévoles restent générés côté serveur.
- **Liens compte ↔ bénévole et reset** (*choix du concepteur*) : les liens vivent dans le flux `crew` ; un reset de Crew les efface avec les bénévoles (nouvelle édition = nouveaux liens). Les rôles Keycloak, eux, restent.
- **Donner l'accès staff** n'est pas un fait du domaine (Keycloak est la source de vérité des rôles) : pas d'événement. C'est une requête HTTP réservée à l'admin (ci-dessous).
- **Liste des comptes** (*choix du concepteur*) : ces données viennent de Keycloak et ne doivent jamais partir dans la diffusion commune (le staff les verrait). Elles passent par deux routes HTTP réservées à l'admin, authentifiées par le même jeton Bearer et le même vérificateur que la WebSocket : `GET /admin/accounts` (comptes, rôle, en attente ou non) et `POST /admin/accounts/:id/staff`. Le lien au bénévole reste une commande WebSocket event-sourcée.
- Un compte qui vient de recevoir le rôle staff l'obtient au prochain rafraîchissement de son jeton (les rôles sont réévalués par Keycloak) : l'écran « Accès en attente » propose « Réessayer », qui rafraîchit le jeton et rouvre la connexion.
- L'affectation « forcée » par l'admin n'a pas de drapeau serveur : la présence n'étant pas une règle, `AssignVolunteer` reste inchangée ; l'avertissement est côté écran.
- La projection Crew expose en plus : présences, lieu, liens compte ↔ bénévole, heures par bénévole.

### 5.10 Matrice des droits (amende §4.2)

| Action | admin | staff |
|---|---|---|
| Créer / renommer / supprimer postes, bénévoles, créneaux ; lieu ; « Copier les créneaux » | ✓ | — |
| Affecter / désaffecter n'importe quel bénévole (y compris en forçant) | ✓ | — |
| Saisir la présence de n'importe qui | ✓ | — |
| Saisir **sa** présence | ✓ (si lié) | ✓ (si lié) |
| **Prendre / changer / quitter un de ses** créneaux | ✓ (si lié) | ✓ (si lié) |
| Voir Planning, Déroulé, Statistiques, Mes créneaux | ✓ | ✓ |
| Comptes : donner l'accès staff, lier / délier | ✓ | — |
| Fest (inscriptions, entrées) et reset | inchangé | inchangé |

### 5.11 Plans de réalisation (dans cet ordre)
Les trois plans partent de `main` **après la fusion de la branche `ux-keycloak`** (phase 4).

1. **Comptes** (suite de la phase 4) : inscription ouverte dans le realm, client technique, port `UserDirectory` + adaptateur Keycloak + factice, routes `/admin/accounts`, `LinkAccount` / `UnlinkAccount`, résolution de `volunteerId` côté serveur et client, sections Comptes de la page Admin, message « compte non relié ».
2. **Planning admin** : non-chevauchement appliqué (§5.8), dates du festival (§5.4), présence et lieu dans le domaine, écran Planning (3 vues, filtres), panneaux poste / bénévole / affectation / présence, ajout à la chaîne et liste collée ; suppression des sous-onglets et composants Bootstrap remplacés.
3. **« Mes créneaux »** : l'écran, `TakeSlot` / `LeaveSlot` / `MoveToSlot`, « Créneaux à pourvoir », atterrissage du staff sur cet écran.

Chaque plan se termine par une démo et une relecture complète.

## 6. Contraintes
- TDD strict, architecture hexagonale par module, CQRS + Event Sourcing de bout en bout (`AGENTS.md`).
- **Jamais hors du design system** : composants et jetons uniquement ; ce qui manque s'ajoute d'abord au design system (test, paire de contraste, section du catalogue). Candidats probables : puce de filtre (chip à bascule), ligne de liste avec action secondaire, section repliable.
- WCAG 2.2 AA, deux thèmes (normal, fort contraste) ; cibles tactiles ≥ 44 px ; libellés en français.
- Le serveur vérifie les droits de chaque commande, refus par défaut ; règle de non-chevauchement inchangée.
- Les événements existants ne changent pas de forme ; les anciens journaux se rejouent (présence absente = toute la journée, lieu absent = vide).
- Édition unique `edition-2026`.

## 7. Laissé au constructeur
- Libellés exacts, micro-copie, animations, ordre des sections du panneau, découpage en composants.
- Seuil de recherche, pagination éventuelle (≈ 40–100 bénévoles : pas nécessaire a priori).

## 8. Choix faits par le concepteur (à vérifier)
- Seul l'admin lie un compte à un bénévole ; l'auto-désignation de §4.2 est abandonnée (§5.6). Le lien est proposé par nom identique, jamais appliqué sans confirmation de l'admin.
- Le staff ne peut prendre ou rejoindre (par « Changer ») qu'un créneau **sous le minimum**, contrôlé par le serveur.
- Le panneau « Affecter » se ferme seul quand le minimum est atteint.
- « Déjà présent » dans la liste collée = nom normalisé identique (espaces, casse, accents).
- Donner l'accès staff passe par une route HTTP admin, sans événement ; la liste des comptes aussi (jamais diffusée).
- Un reset de Crew efface les liens compte ↔ bénévole.
- Un chevauchement ancien, rejoué depuis le journal, est signalé mais pas supprimé.
- Les créneaux gardent le nom du jour ; la date vient de la configuration de l'édition (correspondance par nom).
- `EditionDaysSet` vit dans le flux `crew` (seul module qui l'utilise pour l'instant) : un reset de Crew efface aussi les jours configurés.
