# Refonte UX/UI de Ludinator et design system — conception

Date : 2026-12-10 · Statut : validé

## 1. Intention

Ludinator « fait poussiéreux » : chaque onglet empile des formulaires à gauche et une liste à droite, les actions sont loin des éléments qu'elles modifient, la préparation et le jour J ont le même poids, et l'édition de Crew n'est accessible que par une URL cachée (`/update.html`). Le but est de revoir le parcours et la découvrabilité de chaque fonctionnalité, puis de donner à l'app un look neuf, adossé à un **design system simple, rigoureux et accessible**, partagé par tous les modules.

Utilisateurs :
- **Admin** : prépare le festival (bénévoles, postes, créneaux, affectations, activités), souvent en amont.
- **Staff** : pendant le festival, consulte (planning, programme) et opère (inscrit des personnes aux activités, compte les entrées), le plus souvent sur téléphone, **dehors**.

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs**
- Un shell d'app unique, navigation claire entre Crew et Fest, adapté au téléphone.
- Les actions vivent sur l'élément qu'elles concernent ; plus de formulaires affichés « au cas où ».
- Écrans jour J optimisés pour une main, en extérieur.
- Design system maison : tokens, deux thèmes (normal, fort contraste clair), une dizaine de briques, catalogue vivant, tests.
- Accessibilité WCAG 2.2 AA.
- Rôles admin / staff gérés par l'app et **vérifiés côté serveur**.

**Non-objectifs**
- Changer de sélecteur d'édition : l'édition reste un simple libellé.
- Mode sombre (hors fort contraste).

**Anti-objectifs** (échec même si « ça marche »)
- Un look Bootstrap repeint, incohérent d'un écran à l'autre.
- Un mode fort contraste qui casse des écrans ou oublie des états.
- Une info portée uniquement par la couleur.
- Masquer l'édition côté client sans contrôle serveur.

## 3. Constat (état actuel)

- Pages séparées (`index.html`, `update.html`, `fest.html`, `mioum.html`, `admin.html`), menu déroulant « Crew ▾ », Bootstrap 5.3 via CDN (inutilisable hors ligne), styles inline.
- `/` = Crew en lecture seule, `/update.html` = copie quasi identique avec édition. Aucun lien entre les deux.
- **Le serveur accepte toutes les commandes d'écriture Crew/Fest/Mioum sans contrôle.** Seul le module admin a un mot de passe (stocké dans `localStorage`).
- Crew › Postes : 5 cartes de formulaire permanentes, dont 3 déclenchées depuis la liste.
- Crew : formulaire « Affecter » dupliqué dans Planning et Agenda ; `crew.ts` ne branche que le premier (`querySelector`), celui de l'Agenda ne fonctionne probablement pas.
- Fest : onglet « Créneaux » séparé des activités ; carte « Inscrire une personne » flottante en bas à droite ; sous-compteurs nommés via `prompt()`.
- Libellé d'édition incohérent (« 2026 » / « 2024 » / « Caisse enregistreuse ») ; code : `edition-2024`.
- Icônes en caractères (✕, +, 🗑) sans nom accessible ; `confirm()` / `prompt()` natifs.

## 4. Décisions

### 4.1 Mioum est supprimé
Retrait complet : `mioum.html`, `src/mioum/`, `src/server/mioum/`, entrées Vite (`vite.config.ts` alias + input), menus, reset admin du module, tests associés.

### 4.2 ADR-001 — Une app unique qui s'adapte au rôle

**Contexte** : édition séparée par URL cachée, aucune autorisation serveur, Keycloak désormais retenu pour l’identification.

**Options étudiées**
- A. App unique, rôle fourni par un port « utilisateur courant », composants à états, contrôle serveur. ✅ **retenue**
- B. Garder deux URL, protégées par Keycloak/proxy : peu de code, mais duplication de pages et pas de bascule in-app.
- C. Deux apps séparées (staff / admin) : surdimensionné.

**Décision**
- **Tout le monde s'identifie via Keycloak** (OIDC). Rôles `admin` et `staff` dans Keycloak. Pas d'accès anonyme : une connexion non authentifiée ne voit ni n'écrit rien.
- Port `CurrentUser` côté client : `{ id, name, role: 'admin' | 'staff', volunteerId? }`, alimenté par un adaptateur Keycloak (jeton OIDC). Un adaptateur factice (choix du rôle) sert aux tests et au dev.
- Le mot de passe admin actuel (`AdminPanel`, stocké dans `localStorage`) est supprimé au profit du rôle Keycloak `admin`.
- Le jeton est envoyé à l'ouverture de la connexion WebSocket ; le serveur le valide (signature via JWKS, expiration) et associe l'identité et le rôle à la connexion.
- **Lien compte ↔ bénévole** (validé) : à la première ouverture de « Mes créneaux », la personne choisit son nom dans la liste des bénévoles ; le lien est enregistré côté serveur (`volunteerId` sur le compte) et modifiable par un admin.
- Trois niveaux d'interaction sur les composants : **voir** (tous), **opérer** (staff + admin), **configurer** (admin).
- Une adresse par module ; `update.html` supprimé.
- **Le serveur vérifie le rôle sur chaque commande d’écriture.**

**Matrice des droits**

| Action | admin | staff |
|---|---|---|
| Créer / renommer / supprimer postes, bénévoles, activités, créneaux | ✓ | — |
| Affecter / désaffecter un bénévole | ✓ | — |
| Voir planning, programme, statistiques | ✓ | ✓ |
| Inscrire / désinscrire une personne à une activité | ✓ | ✓ |
| Saisir / corriger des entrées | ✓ | ✓ |
| Administration (reset) | ✓ | — |

### 4.3 Shell et navigation
- Barre supérieure : « Ludinator », onglets **Crew | Fest** (plus de menu déroulant), libellé d'édition unique, menu utilisateur (nom, rôle, bascule fort contraste, lien Admin si admin, connexion/déconnexion).
- Mobile : barre d'onglets en bas (Crew, Fest, Moi).
- `/` ouvre l'écran le plus utile pour le rôle : staff → « Mes créneaux » ; admin → dernier module utilisé.
- Édition : **un seul libellé**, une seule constante partagée, identifiant **`edition-2026`** (client et serveur).

### 4.4 Modèle d'édition : l'élément est le point d'entrée
- **Panneau latéral** (drawer) pour un élément sélectionné : tout ce qui le concerne (nom, minimum, créneaux, « Copier vers… »). Plein écran sur téléphone.
- **Actions rapides en place** : renommer en ligne ; supprimer → toast « Annuler » (pas de `confirm()`).
- Création : « + Nouveau… » en fin de liste.
- S'applique aux bénévoles, postes, activités. L'onglet Fest « Créneaux » disparaît (créneaux dans le panneau de l'activité).

### 4.5 Crew — Planning
- Planning et Agenda fusionnent en **un écran Planning** à trois vues : **À compléter** (par défaut, admin), **Par bénévole**, **Grille**.
- « À compléter » : créneaux groupés par jour, état « ⚠ 1 / 3 » / « ✓ 2 / 2 ».
- **+ Affecter** sur un créneau → sélecteur listant **uniquement les bénévoles disponibles** (sans chevauchement — règle déjà dans le domaine). Le formulaire « Affecter » séparé disparaît.
- Staff : ouvre sur « Mes créneaux ».

### 4.6 Fest — Programme et inscriptions
- Chaque créneau affiche son remplissage (`12 / 20`) et un bouton **Inscrire** qui ouvre un champ nom sous le créneau ; « Complet » quand le max est atteint. Plus de carte flottante.

### 4.7 Fest — Entrées (accueil)
- **Un seul compteur** partagé par les deux personnes de l'accueil, synchronisé en direct (WebSocket existant).
- Une saisie = un groupe : **Adultes** et **Enfants** avec gros boutons −/+ (≥ 52 px), défaut 1 adulte / 0 enfant, **Valider l'entrée · N pers.** puis remise à zéro.
- Toast « Annuler » sur la dernière saisie ; liste des 3 dernières saisies avec « Modifier ».
- Totaux en haut : Total, Adultes, Enfants.
- **Plus de sous-compteurs ni de familles.** La vue par jour (et par heure) est portée par **Fréquentation / statistiques**, calculée à partir des horodatages.
- Impact domaine : simplification de `EntryLog` (suppression `subCounters`, `families`), des use cases `AddSubCounter`, `RemoveSubCounter`, `RecordSubCounterEntries`, `UpdateSubCounterBatch`, `DeleteSubCounterBatch` remplacés par enregistrer / corriger / supprimer une saisie ; projection serveur et événements adaptés.

### 4.8 ADR-002 — Design system maison

**Options étudiées**
- A. Garder Bootstrap et le thémer : peu de travail, mais look Bootstrap résiduel et fort contraste coûteux.
- B. Design system maison (tokens + CSS + briques sur éléments natifs). ✅ **retenue**
- C. Mixte (Bootstrap pour la grille) : deux systèmes cohabitent longtemps.

**Décision** : Bootstrap et son CDN sont retirés. Direction visuelle **« Sobre »** : fond clair, un seul accent (indigo), typo système, densité moyenne.

**Exigence de rigueur (« carré »)**
1. **Tokens** en variables CSS, deux niveaux : primitives (palette, échelle) → sémantiques (`--color-text`, `--color-surface`, `--color-accent`, `--color-warning-text`, `--color-success-text`, `--color-border`, `--focus-ring`, `--space-*`, `--radius-*`, `--font-*`, `--target-min`). Les composants n'utilisent **que** les tokens sémantiques.
2. **Deux thèmes** : normal et **fort contraste clair** (noir sur blanc, bordures 2 px, liens soulignés, focus noir + halo jaune). Activation auto via `prefers-contrast: more` + bascule manuelle mémorisée (`data-theme` sur `<html>`).
3. **Tests de contraste automatisés** : chaque paire texte/fond déclarée est vérifiée (≥ 4.5:1 texte, ≥ 3:1 éléments d'interface et focus) dans les deux thèmes — test Vitest qui échoue si un token régresse.
4. **Briques** (Web Components en light DOM ou classes CSS documentées) : bouton (primaire, secondaire, danger, icône), champ + label + erreur, stepper −/+, badge d'état (icône + texte), liste d'éléments, panneau latéral (`<dialog>`), toast avec action « Annuler » (`aria-live`), onglets / barre de navigation, segmented control (vues), icône SVG avec nom accessible.
5. **Catalogue vivant** : une page `design-system.html` (dev uniquement) montrant chaque brique, chaque état, dans les deux thèmes.
6. **Accessibilité testée** : tests des composants (rôles, labels, navigation clavier, focus rendu après fermeture du panneau) ; contrôle axe-core sur le catalogue.
7. **Règles écrites** : un court `docs/design-system.md` (tokens, quand utiliser quelle brique, règles a11y, à faire / à ne pas faire).

### 4.9 Accessibilité (WCAG 2.2 AA)
Contraste AA, cibles ≥ 44 px (52 px pour le compteur), tout au clavier, focus toujours visible, jamais l'info par la couleur seule, vrais `<label>`, erreurs annoncées (`aria-live`), icônes nommées, `lang="fr"`, mouvement réduit respecté (`prefers-reduced-motion`).

### 4.10 Données existantes
**On repart de zéro.** Pas de migration des anciens événements (sous-compteurs, familles, Mioum) : la base est réinitialisée avant le festival, et l'identifiant d'édition passe à `edition-2026`. Le code n'a pas à relire l'ancien format.

## 5. Contraintes
- Architecture hexagonale par module conservée ; le rôle est un port, les composants UI restent des adapters.
- TDD strict et itératif (AGENTS.md) : une étape, validation, puis la suivante.
- Vanilla TS + Web Components, Vite, Vitest/jsdom, serveur Bun + WebSocket + SQLite existants.
- Fonctionnement hors ligne existant (file d'attente) à préserver ; plus de dépendance CDN.

## 6. Ordre de réalisation proposé
1. Suppression de Mioum.
2. Design system : tokens, thèmes, tests de contraste, briques, catalogue.
3. Shell d'app et navigation.
4. Identification et rôles (ADR-001) : Keycloak (instance de dev en Docker Compose), port `CurrentUser`, validation du jeton et contrôle des rôles côté serveur, lien compte ↔ bénévole.
5. Crew : bénévoles et postes (panneau latéral), puis Planning unifié.
6. Fest : activités et inscriptions, puis compteur d'entrées (avec simplification du domaine), puis Fréquentation.

## 7. Laissé au constructeur
- Teinte exacte de l'accent et échelles (espacements, tailles), dans le respect des tests de contraste.
- Jeu d'icônes SVG (petit set inline, libre de droits).
- Détail des vues statistiques (Crew : heures par bénévole ; Fest : par jour / par heure).
- Bibliothèque OIDC côté client et configuration du realm de dev.

## 8. Choix faits par le concepteur (à vérifier)
- **Pages** : une page HTML par module, un shell commun initialisé une fois par page (thème, `CurrentUser`, WebSocket, file hors ligne). `/` = Crew ; le staff y arrive sur « Mes créneaux ». `admin.html` reste une page séparée, accessible aux admins.
- **« Annuler » sur une suppression** : envoi de la commande différé de 5 s côté client ; pas de commande de restauration. Pour une saisie du compteur, « Annuler » envoie la suppression de la saisie (propagée en direct à l'autre téléphone).
- **Hors ligne et rôles** : l'identité est portée par la connexion ; à la reconnexion (jeton rafraîchi), la file est rejouée ; une commande refusée par le serveur est signalée par un message, jamais perdue en silence.
