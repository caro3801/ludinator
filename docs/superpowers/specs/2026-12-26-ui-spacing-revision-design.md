# Révision UI/UX : espacement, sections, gestion rangée, tri — design

Date : 2026-12-26, révisée le même jour selon les 14 principes d'interface (partie « Principes d'interface »). Suite de `2026-12-10-ux-redesign-design-system-design.md` (design system), `2026-12-11-crew-planning-design.md` (Crew) et `2026-12-12-fest-design.md` (Fest), dont les règles restent valables sauf ce qui est changé ici.

## Intention

En utilisant l'app, l'utilisatrice trouve les éléments **trop serrés**, le **regroupement visuel difficile** à lire pour les postes et les bénévoles, et les listes **incohérentes d'une page à l'autre** (exemple : Administration). Elle veut une révision de l'UI/UX qui passe par le design system, pas une retouche écran par écran.

Cause relevée dans le code : l'espacement **à l'intérieur** des briques suit les tokens, mais **entre** les briques il n'y a pas de règle. Certaines briques portent une marge basse (`.ds-field`, `.ds-table`, `.ds-figures`, `.ds-bar-chart` : 16 px ; `h1, h2, h3, p` : 12 px), d'autres aucune (`.ds-list`, `.ds-card`, `.ds-button`, `ds-segmented`, `.ds-chips`, `.ds-disclosure`, `.ds-notice` hors de son emplacement). Il n'existe aucune brique de mise en page. Exemples : dans Postes, chaque poste est un `ul.ds-list` collé au suivant (bordures qui se touchent) et la ligne du poste a la même allure que celles de ses créneaux ; dans Administration, le bouton « Ajouter » de la section Édition touche le titre « Réinitialiser un module ».

## Objectifs

1. **Une règle d'espacement unique**, portée par le design system et vérifiée par des tests :
   - 32 px (`--space-6`) entre deux sections de la page ;
   - 24 px (`--space-5`) entre deux sous-sections d'une même section (les postes dans « Postes », comme sur la maquette B) ;
   - 8 px (`--space-2`) entre le titre d'une section et son contenu ;
   - 16 px (`--space-4`) entre deux briques d'une même section ;
   - 8 px entre une barre d'outils (recherche, tri, filtres) et la liste qu'elle commande, pour qu'elles forment un seul bloc ; 16 px (1rem) dans « Postes », où la barre est suivie d'un titre de poste (décision de l'utilisatrice, 2026-12-28).
   Les briques ne portent plus de marge externe : c'est le conteneur (section, pile) qui espace ce qu'il contient.
2. **Des sections partout** : une page est faite de sections ; chaque section a un en-tête (titre + éventuelle action à droite) puis son contenu.
3. **Postes : piste B (choisie)**. Le nom du poste sort de la liste et devient l'en-tête d'une section (titre + résumé, ex. « min 2 · 1 à compléter ») ; la liste ne contient que ses créneaux.
4. **La gestion sort du corps des listes (option 2, choisie)**. Créer, coller une liste : un bouton dans l'en-tête de la section (« + Ajouter des bénévoles », « + Nouveau poste », « + Nouvelle activité ») ouvre un panneau latéral (`ds-drawer`) découpé en sections. Les listes ne montrent que les données (consulter, affecter, ouvrir une fiche). La gestion reste faisable sur téléphone ; le futur back-office pourra la reprendre sur ordinateur.
5. **Tri** sur les listes Crew, en plus de la recherche, dans un menu « Trier par » (liste déroulante du design system) :
   - Bénévoles : Nom (A → Z) par défaut ; Moins d'heures d'abord ; Plus d'heures d'abord ; Conflits d'abord.
   - Postes : Nom (A → Z) par défaut ; À compléter d'abord (postes où il manque le plus de monde en premier).
6. **Recherche, tri et filtres collés à la liste** : ordre vertical = en-tête de section (titre + action) → barre d'outils (recherche + tri sur une ligne ; puces de filtre pour Postes) → liste. Le sélecteur de vue (Postes | Bénévoles | Déroulé) reste en haut, à part.
7. **Fest** : la liste « Modifier » des activités au-dessus du programme disparaît ; « + Nouvelle activité » passe dans un en-tête de section ; on modifie une activité en ouvrant sa fiche depuis le programme. **Une activité sans créneau reste retrouvable par un·e admin** (décision de l'utilisatrice) : elle apparaît dans le programme avec « Aucun créneau ».
8. **Tokens d'espacement et de taille en rem** (décision de l'utilisatrice), 1 rem = 16 px, valeurs identiques au réglage par défaut du navigateur :
   - `--space-1` … `--space-8` : 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4 rem ;
   - `--font-size-xs` … `--font-size-2xl` : 0.75, 0.875, 1, 1.125, 1.375, 1.75 rem ;
   - `--target-min` / `--target-large` : 2.75 / 3.25 rem ; `--app-bar-height` / `--bottom-nav-height` : 4 rem.
   Restent en px : `--border-width`, `--focus-ring-width`, `--focus-ring-halo`, `--radius-*` (traits fins, doivent rester nets).

## Principes d'interface

**Pour qui, pour quoi.** Le staff, debout, sur téléphone, plusieurs fois par jour pendant le festival : trouver un créneau ou une personne et agir. Un·e admin, avant et pendant le festival : voir où il manque du monde et affecter. Créer des postes, des bénévoles ou des activités est plus rare : c'est visible, mais secondaire.

Ce qui change dans la conception, relevé dans le code :

| Principe | Constat aujourd'hui | Décision | Étape |
|---|---|---|---|
| Affordance | Une ligne qui s'ouvre au toucher (bénévole, activité) ressemble à une ligne statique. | Une ligne qui **ouvre** une fiche, un panneau ou une page porte un chevron à droite (`ds-list__item--open`), décoratif pour les lecteurs d'écran. Ni les lignes statiques, ni celles qui agissent tout de suite (affecter une personne) n'en ont. | 1 |
| Affordance, cohérence | Un titre de poste qui serait un bouton aurait l'air d'un simple titre. | Le nom du poste est un vrai titre `h3`, non cliquable. « Modifier » (bouton secondaire, nom accessible « Modifier Bar ») est à droite dans l'en-tête ; absent en lecture seule. | 2 |
| Hiérarchie | Aucune taille de titre dans le design system : le navigateur décide. | `h1` `--font-size-2xl`, `h2` `--font-size-xl`, `h3` `--font-size-lg`. Les écarts suivent : 32 px entre sections, 24 px entre sous-sections. | 1 |
| Hiérarchie, simplicité | Créer et affecter ont le même poids visuel. | Les boutons d'en-tête sont secondaires. Un bouton principal n'apparaît que là où il termine une saisie (panneau, formulaire). | 2, 3 |
| Clarté | « + Ajouter » ne dit pas quoi. | « + Ajouter des bénévoles », même texte que le titre du panneau ouvert. Champ « Jour du festival » avec le bouton « Ajouter le jour ». | 1, 2 |
| Retour | Avant le premier état reçu, Crew, Fest et les comptes n'affichent rien : on ne distingue pas « ça charge » de « c'est vide ». | Chaque écran montre « Chargement… » (`role="status"`) jusqu'au premier état. Hors ligne au démarrage : « Hors ligne. Les données s'afficheront au retour de la connexion. » | 1 (comptes), 2, 3 |
| Retour, accessibilité | Dans Crew, le résultat d'une recherche n'est ni compté ni annoncé (Fest le fait). | Le compteur du titre suit la recherche (« Bénévoles (3 sur 24) ») et une région `role="status"` l'annonce. Changer le tri garde le focus sur le menu. | 2 |
| Prévention des erreurs | « Ajouter » avec un champ vide, ou un jour déjà présent, ne fait rien et ne dit rien. | Le bouton reste actif et l'erreur s'affiche sous le champ : « Choisis une date. », « Ce jour est déjà dans la liste. », « Indique un nom. » | 1, 2 |
| Contrôle | « Retirer » un jour agit tout de suite, sans retour possible. | Le toast « samedi 4 juillet 2026 retiré » propose « Annuler », comme pour les liens de comptes. | 1 |
| Contrôle, retour | La confirmation d'une réinitialisation s'ouvre tout en bas de la page, loin du bouton touché. | Elle s'ouvre dans la section du bouton, sous sa liste. Une seule à la fois ; titre, conséquences et focus inchangés. | 1 |
| Clôture | Un panneau de création se termine sans suite proposée. | Après un ajout : toast « Léa ajouté·e » avec l'action « Voir la fiche » ; le panneau reste ouvert pour enchaîner. Après une liste collée : « 12 bénévoles ajouté·es ». Après « Nouveau poste » : le panneau montre « Créneaux » et son bouton d'ajout. | 2 |
| Souplesse, mise en page | Tout est en une colonne étroite. | Une colonne, sur ordinateur aussi. Le vrai usage sur ordinateur est celui du back-office, hors de ce projet. | — |

**États à couvrir pour chaque liste** (démo et tests) : chargement, vide (avec l'action pour commencer, si on a le droit), aucun résultat de recherche (avec « Effacer la recherche »), erreur, hors ligne, rempli.

**Compromis assumés**

- **Tri mémorisé** : efficacité avant valeur par défaut. Sans risque ici (ni droit, ni coût) et toujours visible dans le menu. La recherche et les filtres ne sont pas mémorisés : une liste incomplète au retour tromperait.
- **« Ajouter » tout court** reste à côté du champ Nom, sous le titre « Un·e bénévole » : le titre dit déjà quoi, et la ligne doit tenir à 390 px.
- **Pas de raccourcis clavier** : l'usage est tactile ; à revoir avec le back-office.

Ce sont des règles de bon sens, pas une preuve : le mieux sera de regarder deux ou trois personnes chercher un créneau et affecter quelqu'un pendant la démo de l'étape 2.

## Non-objectifs

- Le back-office admin sur ordinateur (fonctionnalité suivante du backlog) ; ici seulement l'admin actuelle remise à la règle.
- Les 22 points différés de `docs/superpowers/deferred/2026-12-11-design-system-deferred.md`, sauf ceux que la règle règle d'elle-même (ex. « conteneur d'erreur de champ toujours présent → espace vide », « tailles littérales »). Les autres restent différés.
- Aucune commande, aucun événement, aucun changement de projection : le tri et le rangement de la gestion ne touchent que l'affichage (couche application client + UI).
- Pas de tri sur le programme Fest (déjà rangé par jour et par heure) ni sur les listes de l'administration (courtes).
- Pas de bouton « inverser l'ordre » : les deux sens utiles sont des entrées du menu.

## Anti-objectifs (échec même si « ça marche »)

- Un écran qui invente son propre écart (`style`, classe locale, marge ad hoc) : retour de l'incohérence.
- Une brique qui garde une marge externe : l'écart dépendrait encore de la brique du dessus.
- Perdre une capacité de gestion sur téléphone (ex. ne plus pouvoir rouvrir une activité sans créneau).
- Un écran vide sans explication, ou un bouton qui ne fait rien sans le dire.
- Régression d'accessibilité : focus perdu à l'ouverture ou à la fermeture d'un panneau de gestion, titres de section non navigables, contraste.

## Contraintes

- AGENTS.md : TDD strict, hexagonal, design system seul (aucune couleur, espacement, z-index ou attribut `style` en dur), tutoiement (garde `src/shared/tutoiement.test.ts`), « s'arrêter et attendre la validation » entre étapes.
- `docs/design-system.md` : toute nouvelle brique passe par test d'abord, paire de contraste si besoin, section du catalogue, doc.
- Le thème Keycloak `keycloak/themes/ludinator/login/resources/css/ds.css` est généré depuis les tokens (`npm run keycloak-theme`, aussi lancé par `npm run tokens`) ; un test de synchronisation échoue s'il dérive : le régénérer après le passage en rem et vérifier la page de connexion.
- `ds-drawer` : ne jamais remplacer le contenu de l'hôte pendant qu'il est ouvert ; passer par `drawer.body` (point différé DS-1).
- Les listes Crew sont reconstruites à chaque diffusion d'état et rendent le focus par `data-key` : à conserver avec les nouvelles structures.

## Approches

| Approche | Pour | Contre |
|---|---|---|
| **A. Design system d'abord, puis les écrans un par un** (retenue) | la règle est posée et testée avant qu'un écran s'en serve : même écart partout ; une démo par étape | on voit les écrans changer seulement à partir de l'étape 2 (sauf Administration) |
| B. Écran par écran, briques ajoutées au fil de l'eau | un premier écran amélioré plus tôt | chaque écran risque sa variante : c'est l'incohérence à supprimer |
| C. Règle CSS globale sur la page (`.ds-page > * + *`) sans toucher la structure | très rapide | ne crée ni sections ni regroupement (ne règle pas Postes/Bénévoles) ; fragile |

## Ce qui est décidé

### Étape 1 — Design system (+ Administration, catalogue)

- **Tokens en rem** (objectif 8), régénération de `tokens.generated.css` et du `ds.css` Keycloak. Garde : espacements et tailles de texte en rem.
- **Briques de mise en page** (pur CSS, classes `ds-…`, noms finaux laissés au constructeur dans l'esprit des existantes) :
  - **section** : conteneur d'une section ; espace de 32 px avec la section précédente ; `<section aria-labelledby>` nommée par son titre ;
  - **en-tête de section** : titre à gauche, actions à droite sur la même ligne (passe à la ligne sur petit écran), 8 px avec le contenu ; peut porter un résumé discret (`ds-list__meta`-like) ;
  - **pile** : empile ses enfants avec 16 px ;
  - **barre d'outils** : recherche + tri (et puces) sur une ligne qui se replie sur petit écran ; 8 px avec la liste suivante ;
  - **champ + bouton en ligne** : un champ et son bouton d'action alignés en bas.
- **Marges externes retirées** des briques qui en portent (`.ds-field`, `.ds-table`, `.ds-figures`, `.ds-bar-chart`, et `h1, h2, h3, p` de `base.css`). Garde : aucune brique de `components/*.css` ne déclare de marge externe (seules les briques de mise en page espacent). Le conteneur d'erreur de champ vide ne doit plus créer d'espace.
  - **Portée de la garde (choix du designer)** : interdit les marges **verticales** (`margin`, `margin-block*`) posées sur la racine d'une brique. Restent permis : le centrage et la poussée en ligne (`margin-inline: auto` de `.ds-page`, `margin-inline-start: auto` de la barre d'app) et les marges **internes** entre les éléments d'une brique (`.ds-card__actions`, `.ds-notice__actions`). `.ds-notice-slot > .ds-notice` passe à un espacement porté par l'emplacement (padding ou pile), plus de marge sur le message.
- **Thème Keycloak (choix du designer)** : `keycloakThemeCss()` (`src/design-system/keycloakTheme.ts`) copie `base.css` et `field.css` dans `ds.css` ; les gabarits de connexion dépendent des marges retirées. Le CSS des briques de mise en page est **ajouté aux sources copiées**, et les gabarits Freemarker (`login.ftl`, `register.ftl`, etc.) sont restructurés avec ces briques (section, pile). Pas de rattrapage local dans `login.css` (ce serait un écart ad hoc, anti-objectif). La règle s'applique donc aussi à `keycloak/themes`. Validation : pages de connexion revues à l'œil, mêmes écarts qu'avant à peu près, tests de messages et de synchronisation verts.
- **Écrans qui dépendaient de ces marges** : tous les écrans existants perdent leurs écarts actuels au passage ; pour que l'étape soit livrable seule, l'étape 1 enveloppe au minimum chaque écran dans une pile au niveau de la page (écarts réguliers partout), sans encore restructurer Crew et Fest.
- **Administration** remise à la règle : sections Comptes, Édition, Réinitialiser un module, Données personnelles ; « Jour du festival » + « Ajouter le jour » en ligne ; confirmations dans leur section ; chargement des comptes, erreurs de date et annulation d'un retrait (voir « Principes d'interface »).
- **Panneau latéral** : son corps suit la règle (sections du panneau espacées de 32 px, titres de section du panneau à 8 px de leur contenu).
- **Texte agrandi** : à 200 %, aucun écran ne défile en largeur (mesuré : sans rien changer, le passage en rem ferait déborder tous les écrans à 390 px). Les briques concernées passent à la ligne.
- **Lignes qui ouvrent et titres** : variante `ds-list__item--open` (chevron), tailles de `h1` à `h3` par tokens. S'appliquent d'un coup à toute l'app et à la connexion.
- **Catalogue** : une section par nouvelle brique, plus une page d'exemple « section avec en-tête, barre d'outils et liste ». `docs/design-system.md` : nouvelle partie « Mise en page et espacement » (la règle, les briques), garde-fous mis à jour.

### Étape 2 — Crew

- **Postes** : une section par poste (piste B). En-tête = nom du poste (titre `h3`) + résumé (min, nombre à compléter) + « Modifier », qui ouvre le panneau du poste (absent en lecture seule) ; contenu = liste des créneaux (statut, « + Affecter »). « Aucun créneau » dans la liste d'un poste vide. Une section englobante « Postes (N) » porte « + Nouveau poste » dans son en-tête, puis la barre d'outils (puces jours, « À compléter (N) », recherche, tri), puis les sections de poste.
- **Bénévoles** : section « Bénévoles (N) » avec « + Ajouter des bénévoles » dans l'en-tête, barre d'outils (recherche, tri), liste. Ce bouton ouvre un panneau « Ajouter des bénévoles » à deux sections : « Un·e bénévole » (champ Nom + Ajouter en ligne, ajout en chaîne comme aujourd'hui) et « Coller une liste » (brique `bulk-add-volunteers` existante, son aperçu et ses refus inchangés).
- **Panneau d'un bénévole** : Compte, Présence, Créneaux en sections selon la règle (contenu inchangé).
- **Panneau d'un poste**, Déroulé, Mes créneaux, Stats : remis à la règle (sections, piles), contenu inchangé.
- **« À compléter » (choix du designer)** : même définition que la puce existante « À compléter (N) » (`todoCount`, `src/crew/application/planning/filters.ts`) : un créneau est à compléter quand il n'a pas atteint son minimum. Le résumé d'en-tête d'un poste dit le nombre de ses créneaux à compléter (« 1 à compléter », « complet » à 0) ; il suit les filtres jours actifs, comme la puce. Le tri « À compléter d'abord » range les postes par ce même nombre décroissant, puis par nombre de personnes manquantes (Σ max(0, min − affecté·es)) décroissant, puis par nom ; un poste sans créneau va en fin. Résumé et tri ne peuvent donc pas se contredire.
- **Tri** (objectif 5) : fonctions pures dans `src/crew/application/planning/` à côté de `volunteersView` / `postsView` (ordre stable, `localeCompare(…, 'fr')` en départage), testées d'abord. Mémorisé **par appareil** via un port (modèle : `FestViewStore` + adaptateur `LocalStorage…`). En lecture seule (staff), le tri reste disponible (c'est de la consultation).
- **Barre d'outils partagée** : aujourd'hui `planning-filters-bar` est commune aux trois vues, en haut ; elle passe sous l'en-tête de la section de la vue affichée. Les puces jours / « À compléter » restent pour Postes et Déroulé ; Bénévoles garde la recherche seule (décision 2026-12-11), plus le tri.

### Étape 3 — Fest

- **Programme** : section « Programme » ; pour un·e admin, « + Nouvelle activité » dans son en-tête ; la liste « Modifier » (`adminBar`) disparaît. Modifier une activité (**choix du designer**) : pour un·e admin, la zone titre d'un créneau (aujourd'hui un `div.ds-list__item`, `ProgrammeView.ts`) devient un `button.ds-list__item` qui ouvre le panneau de l'activité, comme les lignes Crew ; chevron comme toute ligne qui ouvre, nom accessible « Modifier <activité> », `data-key` stable pour le retour du focus. Pas de troisième bouton sur la ligne (trop chargé à 390 px). Le staff garde la ligne statique, sans panneau. Les lignes « Sans créneau » utilisent le même contrôle. Barre d'outils (filtres jours, recherche) collée au programme. Les jours restent des sections.
- **Activités sans créneau** : aujourd'hui `programmeView` ne liste que des créneaux, donc une activité sans créneau n'apparaît nulle part sauf dans la liste « Modifier ». **Choix du designer** : pour un·e admin seulement, une dernière section « Sans créneau » en fin de programme liste ces activités avec « Aucun créneau » ; toucher une ligne ouvre le panneau de l'activité. Le staff ne la voit pas (rien à y faire). Respecte les filtres de recherche (nom), ignore les filtres jours.
- **Compteur d'entrées, Fréquentation, panneau d'activité** : remis à la règle, contenu inchangé.

## Laissé au constructeur

- Noms exacts des classes des nouvelles briques, dans le style de `docs/design-system.md`.
- Libellés exacts du menu de tri (le sens proposé ci-dessus est fixé).
- Clé de stockage du tri (préfixe `ludinator:` comme l'existant) et forme du port.
- Ordre des commits et découpage fin de chaque étape en tâches (un plan par étape).
- Où la règle demande un arbitrage visuel non prévu ici : choisir la solution la plus simple qui respecte la règle, la noter pour la démo.

## Validation

Une démo après chaque étape, sur une copie de la base, téléphone (390 px) et ordinateur, thème normal et fort contraste, et avec la taille de texte du navigateur augmentée (vérifie le passage en rem). À chaque fois : la tâche principale au doigt puis au clavier, et chaque échec provoqué (champ vide, doublon, hors ligne, refus du serveur) :

1. Administration et catalogue avec la règle ; page de connexion Keycloak inchangée à l'œil.
2. Postes en sections, gestion dans les panneaux, recherche et tri près de la liste, tri mémorisé.
3. Programme sans la liste « Modifier », activité sans créneau retrouvable par un·e admin.
