# Design system Ludinator

Code : `src/design-system/` · Catalogue vivant (dev uniquement) : `/design-system.html` (`make dev` ou `npm run dev`).

## Principes

- **Sobre** : fond clair, un seul accent (indigo), typo système, densité moyenne. Pas de décor gratuit.
- **Accessibilité WCAG 2.2 AA** : contraste ≥ 4.5:1 pour le texte, ≥ 3:1 pour les éléments d'interface et le focus, dans les deux thèmes ; cibles ≥ 44 px (52 px pour le compteur d'entrées) ; tout au clavier ; focus toujours visible ; vrais `<label>` ; icônes nommées ; `prefers-reduced-motion` respecté.
- **Jamais l'info par la couleur seule** : un état porte toujours un texte et/ou une icône (badge d'état, erreur de champ avec icône `warning`, bouton désactivé en bordure pointillée, option choisie en gras + soulignement en fort contraste).
- **Jamais hors design system** : un écran n'utilise que les briques et les tokens d'ici. Pas de couleur, d'espacement, de rayon ou de `z-index` en dur, pas d'attribut `style`, pas de classe Bootstrap dans un écran migré. S'il manque quelque chose, on l'ajoute au design system (procédure plus bas), puis on l'utilise.

## Mise en place

```ts
import { initTheme } from './design-system' // importe index.css + enregistre les Web Components
initTheme() // applique le thème mémorisé (localStorage `ludinator:theme`)
```

## Tokens

Source unique : `src/design-system/tokens/tokens.ts`. Le CSS `tokens/tokens.generated.css` est **généré** (`npm run tokens`) ; ne jamais le modifier à la main (un test vérifie qu'il est à jour). Tous les tokens s'utilisent en `var(--nom)`.

### Couleurs sémantiques (par thème)

| Token | Usage |
|---|---|
| `--color-bg` | Fond de page |
| `--color-surface` | Fond des cartes, listes, panneaux, champs |
| `--color-text` | Texte courant |
| `--color-text-muted` | Texte secondaire (aide, méta) — reste ≥ 4.5:1 |
| `--color-border` | Séparateurs discrets (non porteurs d'info) |
| `--color-border-strong` | Bordures porteuses d'info (champs, boutons secondaires) — ≥ 3:1 |
| `--color-accent` / `--color-accent-hover` | Fond d'action principale, liens |
| `--color-on-accent` | Texte / icône posé sur l'accent |
| `--color-accent-subtle` / `--color-accent-subtle-text` | Survol léger, texte d'action secondaire / ghost |
| `--color-warning-bg` / `--color-warning-text` | État « à compléter » |
| `--color-success-bg` / `--color-success-text` | État « complet / ok » |
| `--color-danger` / `--color-on-danger` / `--color-danger-hover` | Bouton danger (fond, texte, survol) |
| `--color-danger-subtle-text` | Texte d'erreur sur surface |
| `--color-focus` / `--color-focus-halo` | Anneau de focus (encre sombre, distincte de l'accent) et son halo |
| `--color-series-1` / `--color-series-2` | Séries d'un graphique (`<ds-bar-chart>` : adultes / enfants) — chacune ≥ 3:1 contre `--color-surface` et `--color-bg`, et ≥ 1,5:1 entre elles |

### Échelle (commune aux deux thèmes)

- Espacements, tailles de texte, cibles et hauteurs de barres sont en `rem` : ils suivent la taille de texte du navigateur. Rayons, bordures et anneau de focus restent en px.
- Espacements `--space-1` … `--space-8` (0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4 rem, soit 4, 8, 12, 16, 24, 32, 48, 64 px à la taille de texte par défaut du navigateur, 16 px).
- Rayons `--radius-sm|md|lg` ; bordure `--border-width` (1 px normal, 2 px fort contraste).
- Typo `--font-family`, `--font-size-xs` … `--font-size-2xl` (0.75, 0.875, 1, 1.125, 1.375, 1.75 rem, soit 12, 14, 16, 18, 22, 28 px), `--font-weight-regular|semibold|bold`, `--line-height`.
- Cibles `--target-min` (2.75rem, 44 px), `--target-large` (3.25rem, 52 px).
- Barre du bas `--bottom-nav-height` (4rem, 64 px) : hauteur minimale de `.ds-bottom-nav`, réservée en bas de page (`padding-block-end` du `body`, `scroll-padding-block-end` de `html`) sous 40rem.
- Colonne de page `--page-max-width` (60rem) : largeur maximale de `.ds-page`.
- Barre d'app `--app-bar-height` (4rem, 64 px) : hauteur minimale de `.ds-app-bar` (collante) et marge de défilement gardée sous elle (`scroll-padding-block-start` de `html`).
- Focus `--focus-ring-width` (3 px, épaisseur du contour), `--focus-ring-halo` (6 px, étendue du halo).
- Durée `--duration` (mise à 0 sous `prefers-reduced-motion`).
- **Empilement** : `--z-raised` (1 — un élément qui doit passer au-dessus de ses voisins, ex. option focalisée d'un segmented), `--z-overlay` (100 — barres collantes, menus, superpositions non modales), `--z-toast` (1000 — les toasts, au-dessus du contenu de la page et des superpositions). Le panneau latéral est un `<dialog>` modal : il est dans la *top layer*, au-dessus de tout `z-index`, et rend le reste de la page inerte ; c'est pourquoi le toaster place sa région **dans** le dialog modal ouvert (voir Toast).

## Thèmes

- **Normal** et **fort contraste clair** (noir sur blanc, bordures 2 px, liens et boutons ghost soulignés, focus noir + halo jaune).
- Activation automatique par `prefers-contrast: more`, sauf si l'utilisateur a choisi « Normal ».
- Bascule manuelle : `setThemePreference('auto' | 'normal' | 'contrast', store?)` (exporté par `src/design-system/index.ts`) mémorise la préférence via le port `ThemeStore` (adaptateur `LocalStorageThemeStore`, par défaut) puis pose ou retire `data-theme` sur `<html>`. `getThemePreference(store?)` la relit ; `THEME_LABELS` fournit les libellés français (« Auto », « Normal », « Fort contraste ») et `THEME_PREFERENCES` la liste ordonnée : un seul endroit pour les libellés.
- Un style propre au fort contraste s'écrit deux fois : `:root[data-theme="contrast"] …` et dans `@media (prefers-contrast: more) { :root:not([data-theme="normal"]) … }`.

## Attribut `hidden`

`base.css` pose `[hidden] { display: none !important; }` : plusieurs briques fixent leur propre `display` (`ds-status`, rangées flex), ce qui l'emporterait sinon sur la règle du navigateur. `hidden` masque donc toujours, quelle que soit la brique (garde-fou dans `tokensOnly.test.ts`).

## Règle du focus

Le focus est dessiné globalement par `base.css` (`:focus-visible` : contour `--color-focus` d'épaisseur `--focus-ring-width` + halo `--color-focus-halo` de `--focus-ring-halo`). La couleur de focus est une **encre sombre distincte de l'accent** dans les deux thèmes (noir), et des paires de contraste garantissent ≥ 3:1 contre le fond, la surface, **l'accent** et son propre halo : l'anneau reste visible autour d'un bouton principal ou d'une option choisie. Une brique peut en plus élever l'élément focalisé (`position: relative; z-index: var(--z-raised)`) pour que l'anneau passe au-dessus de ses voisins. Ne jamais supprimer `outline` sans le remplacer.

## Titres et texte agrandi

`base.css` fixe la taille des titres par jeton : `h1` `--font-size-2xl`, `h2` `--font-size-xl`, `h3` `--font-size-lg` ; un mot long se coupe (`overflow-wrap: anywhere`) au lieu d'élargir la page. Quand le texte du navigateur est agrandi, les briques se replient (listes, en-têtes de section, segmented, chiffres clés, stepper, toast) au lieu de défiler horizontalement (garde-fou : `components/reflow.test.ts`).

## Mise en page et espacement

L'espace entre les blocs vient du `gap` du conteneur, jamais d'une marge posée par un écran. La règle :

- 32 px (`--space-6`) entre deux sections ;
- 24 px (`--space-5`) entre deux sous-sections ;
- 8 px (`--space-2`) entre un titre et son contenu, et entre une barre d'outils et sa liste ; 16 px (`ds-stack`) quand elle est suivie de blocs titrés (les postes) ;
- 16 px (`--space-4`) entre deux briques d'une section.

| Classe | Rôle | Règles |
|---|---|---|
| `ds-sections` | contient des sections (page, corps de panneau) | colonne, `--space-6` |
| `ds-sections--nested` | sous-sections d'une section (avec `ds-sections`) | `--space-5` |
| `ds-section` | un titre puis son contenu | colonne, `--space-2` |
| `ds-section__header` | titre, résumé, actions | rangée qui se replie, centrée, `--space-2` |
| `ds-section__heading` | titre et résumé groupés, à côté des actions | prend la place restante et se replie sur elle-même : les actions restent sur la première ligne du titre ; elles passent dessous quand la place restante est plus étroite que le mot le plus long du titre, ou que 5rem (texte agrandi) ; un mot n'est coupé que s'il dépasse la ligne entière |
| `ds-section__count` | compte dans un titre, « (3 sur 5) » (`span` dans le `h2` ou `h3`, lui-même dans `ds-section__heading` s'il y a des actions) | `--font-size-sm`, `--color-text-muted` ; sous 40rem, toujours sur sa propre ligne : la hauteur de l'en-tête ne change pas avec le compte |
| `ds-section__meta` | résumé discret | `--font-size-sm`, `--color-text-muted` |
| `ds-section__actions` | actions de la section, à droite | rangée, `--space-2` |
| `ds-stack` | briques empilées | colonne, `--space-4` |
| `ds-parts` | infos courtes côte à côte (heures, lieu, noms), sans signe entre elles : l'écart suffit ; passe à la ligne. Dans une phrase, un titre ou un bouton : virgule ou deux-points | `--space-3` |
| `ds-stack--tight` | éléments liés : boutons empilés, champ et son statut (avec `ds-stack`) | `--space-2` |
| `ds-toolbar` | recherche, tri, puces | rangée qui se replie, `--space-2` : les filtres, puis `ds-toolbar__search` (`ds-search` et `ds-menu` de tri, jamais séparés) à côté, ou dessous si la place manque |
| `ds-actions` | boutons côte à côte | rangée qui se replie, `--space-2` |

`ds-section` met 8 px entre **tous** ses enfants directs (titre, barre d'outils, liste). Plusieurs briques à 16 px vont dans une `ds-stack` à l'intérieur.

```html
<main class="ds-page ds-sections">
  <section class="ds-section" aria-labelledby="volunteers-title">
    <div class="ds-section__header">
      <div class="ds-section__heading"><h2 id="volunteers-title">Bénévoles <span class="ds-section__count">(3)</span></h2></div>
      <div class="ds-section__actions"><button type="button" class="ds-button ds-button--secondary">Ajouter</button></div>
    </div>
    <div class="ds-toolbar">…filtres… <div class="ds-toolbar__search">…recherche et tri…</div></div>
    <ul class="ds-list">…</ul>
  </section>
</main>
```

- Dans une `ds-stack`, les boutons (hors `--block`), `ds-segmented`, `ds-status` et `ds-stepper` gardent leur largeur naturelle.
- Un conteneur vide (`div` ou `ul` dans une `ds-stack`, tout enfant de `ds-sections`) ne prend pas d'écart ; les régions live (`aria-live`, `role="status"`, `role="alert"`) restent rendues. Un `role="status"` vide posé dans une `ds-section` ou une `ds-stack--tight` reste rendu sans prendre d'écart.
- Catalogue : section « Mise en page ».

## Briques

Toutes en light DOM : le CSS global s'applique, aucun Shadow DOM.

### Icône — `<ds-icon>`
- Quand : toute icône. Jamais de caractère (✕, +, 🗑) ni d'emoji comme icône.
- Markup : `<ds-icon name="trash"></ds-icon>` (décorative, `aria-hidden`) ou `<ds-icon name="trash" label="Supprimer"></ds-icon>` (porteuse de sens, `role="img"` + `aria-label`).
- a11y : une icône seule dans un bouton **doit** avoir `label` (ou le bouton un `aria-label`).
- Source : **Phosphor** (`@phosphor-icons/core`), graisse **regular** uniquement. Noms disponibles : `plus`, `minus`, `close`, `edit`, `trash`, `copy`, `check`, `warning`, `user`, `chevron-down`, `undo`, `users`, `ticket`, `user-circle`, `wifi-slash`, `info`, `discord`, `google` (logos de connexion).
- **Ajouter une icône** : dans `components/icons.ts`, importer le SVG en `?raw` depuis `@phosphor-icons/core/assets/regular/<nom-phosphor>.svg?raw`, l'ajouter au type `IconName` et à la table `ICONS` sous un nom métier ; écrire d'abord le test (`DsIcon.test.ts`) ; elle apparaît ensuite automatiquement dans le catalogue.

### Bouton — classes `.ds-button`
- Variantes : `--primary` (l'action principale, une par zone), `--secondary`, `--danger` (destructif), `--ghost` (action discrète), `--icon` (carré, icône seule), `--block` (pleine largeur).
- Markup : `<button type="button" class="ds-button ds-button--primary">Enregistrer</button>`.
- a11y : toujours un `<button>` (ou `<a>` pour une navigation) ; bouton icône nommé ; désactivé via `disabled` ou `aria-disabled="true"` (rendu en bordure pointillée, pas seulement grisé).

### Champ — classes `.ds-field`
- Markup :
  ```html
  <div class="ds-field">
    <label class="ds-field__label" for="tel">Téléphone</label>
    <input class="ds-field__input" id="tel" aria-invalid="true" aria-describedby="tel-err">
    <p class="ds-field__hint">…</p>
    <p class="ds-field__error" id="tel-err" aria-live="polite"><ds-icon name="warning"></ds-icon><span>Le numéro doit contenir 10 chiffres.</span></p>
  </div>
  ```
- **Erreurs annoncées (spec 4.9)** : **le conteneur d'erreur existe toujours, on remplit son texte.** Chaque champ a dès le départ son `<p class="ds-field__error" aria-live="polite">` (vide s'il n'y a pas d'erreur) et l'`id` de ce conteneur est toujours dans `aria-describedby`. Pour afficher une erreur : remplir le conteneur (icône `warning` + texte) et poser `aria-invalid="true"` ; pour l'effacer : vider le conteneur et retirer `aria-invalid`. Ne jamais créer ni remplacer le conteneur au moment de l'erreur : une région live insérée à ce moment n'est pas annoncée. (Le catalogue montre la démo « Code postal ».)
- **Contrôle et bouton** : `<div class="ds-field__row">` **dans** `.ds-field`, entre le label et l'erreur, contient le contrôle puis le bouton. Le bouton reste à côté du champ quelle que soit la longueur de l'erreur ; il passe à la ligne si la place manque.
- **Liste déroulante** : `<select class="ds-field__input">` dans le même `.ds-field` (même bordure, hauteur ≥ 44 px, focus visible, deux thèmes). La flèche est dessinée en CSS avec les jetons (`--color-text`, `--space-*`), sans image ni nouvelle couleur. Catalogue : section « Liste déroulante ».
- **Zone de texte** : `<textarea class="ds-field__input">` dans le même `.ds-field` (même rendu que l'input, hauteur minimale de 6 lignes, redimensionnable en hauteur seulement). Catalogue : section « Zone de texte ».
- a11y : vrai `<label for>` ; aide et erreur reliées par `aria-describedby` ; erreur = `aria-invalid="true"` + texte + icône `warning`, dans une région `aria-live` permanente.

### Badge d'état — `<ds-status>`
- Quand : afficher un état (remplissage d'un créneau, etc.).
- Markup : `<ds-status tone="warning">1 / 3</ds-status>` ; `tone` = `warning` | `success` | `danger` | absent (neutre). L'icône est ajoutée automatiquement. Avec le texte agrandi sur un téléphone, ses marges se resserrent pour ne pas couper les mots.
- a11y : le texte porte l'information ; la couleur n'est qu'un renfort.

### Message — classes `.ds-notice`
- Quand : l'**état bloquant d'une page** (« Accès en attente », « Service d'identification injoignable », « Réservé aux admins »), ou la **confirmation en ligne d'une action irréversible** (ton `--warning`, titre « Réinitialiser Crew ? » avec une espace insécable avant « ? », texte d'avertissement relié par `aria-describedby`, actions « Confirmer la réinitialisation » en `ds-button--danger` puis « Annuler » ; à l'ouverture le focus va sur le titre (`tabindex="-1"`) pour que l'avertissement soit lu, Tab atteint ensuite « Confirmer » ; à la fermeture il revient au bouton d'origine). Les boutons posés sur le fond `--color-warning-bg` ont leurs paires de contraste (remplissage danger, bordure secondaire, focus). Le catalogue montre cette variante. Pas pour une confirmation passagère (« Crew réinitialisé ») : c'est un toast.
- Tons : `--info` (accent subtil, icône `info`), `--warning` (icône `warning`), `--danger` (icône `close`) ; icônes alignées sur `<ds-status>`. L'information passe par l'icône **et** le titre, jamais la couleur seule.
- Markup :
  ```html
  <section class="ds-notice ds-notice--warning" aria-labelledby="notice-title">
    <ds-icon class="ds-notice__icon" name="warning"></ds-icon>
    <h2 class="ds-notice__title" id="notice-title">Accès en attente</h2>
    <p class="ds-notice__body">Votre compte n'a pas encore accès à Ludinator.</p>
    <div class="ds-notice__actions"><button type="button" class="ds-button ds-button--secondary">Se déconnecter</button></div>
  </section>
  ```
- Pur CSS (aucun comportement à porter) ; couleurs : paires de contraste texte/fond et bordure/fond de chaque ton, testées dans les deux thèmes.
- a11y : `<section>` nommée par son titre (`aria-labelledby`), un `h2`, ou un `h3` à l'intérieur d'une section ; actions = boutons DS.
- **Message inséré en cours de route** (ex. `shell.problem`) : une insertion silencieuse n'est ni annoncée ni trouvée. Poser `tabindex="-1"` sur le titre et **y déplacer le focus** à l'apparition (le lecteur d'écran lit le titre, la suite se parcourt depuis là) ; ne pas bouger le focus quand le message disparaît.
- **Sans icône** : le titre, le texte et les actions prennent toute la largeur. Avec une icône, elle est le premier enfant du message.
- **Texte agrandi** : un mot long, dans le texte ou dans un bouton du message, se coupe au lieu d'élargir la page.
- **Placement dans une page** : insérer le message dans un conteneur `.ds-notice-slot` ; le conteneur rempli porte la marge intérieure `--space-4` (le message ne colle pas aux bords sous la barre d'app), et le conteneur vide ne prend aucune place. `<app-shell>` en porte un sous sa barre. Dans une `.ds-page`, dont la marge intérieure fait déjà la gouttière, le conteneur n'ajoute rien (`padding: 0`).

### Page — classe `.ds-page`
- Quand : le contenu principal d'un écran migré (`<main class="ds-page">`, ex. `admin.html`).
- Colonne centrée (`margin-inline: auto`), largeur maximale `--page-max-width`, marge intérieure `--space-4`. Pur CSS (`components/page.css`).
- Catalogue : section « Page », la démo est un `<div class="ds-page">` (le catalogue a déjà son `<main>`).
- a11y : un seul `<main>` par page ; tout le contenu de l'écran y est (règle axe `region`).

### Stepper −/+ — `<ds-stepper>`
- Quand : saisir un petit nombre au pouce (compteur d'entrées).
- Markup : `<ds-stepper label="Adultes" value="1" min="0" max="99"></ds-stepper>` ; émet `change` (`detail.value`).
- Valeur : `stepper.value` est toujours bornée par `min`/`max` (0 et 99 par défaut) ; l'attribut `value` garde le nombre de l'auteur, si bien que l'ordre des attributs n'a aucun effet et qu'un `max` relevé plus tard retrouve la valeur voulue.
- a11y : groupe nommé par le label, boutons « Diminuer / Augmenter <label> », valeur annoncée (`aria-live`), cibles 52 px.

### Vues — `<ds-segmented>`
- Quand : basculer entre 2 à 4 vues d'un même contenu.
- Markup : `<ds-segmented label="Vue" value="todo"><button value="todo">À compléter</button><button value="grid">Grille</button></ds-segmented>` ; émet `change` (`detail.value`).
- a11y : `radiogroup` nommé, options `radio` avec `aria-checked`, flèches clavier ; l'option choisie est en gras, avec une barre plate en bas (soulignée en plus en fort contraste), pas seulement colorée ; en couleurs forcées, la barre devient une vraie bordure.
- Option indisponible : `aria-disabled="true"` sur le bouton (jamais `disabled`), avec la raison en `title`. On peut l'atteindre au clavier, pas la choisir ; un clic ou Entrée émet `unavailable` (`detail.value`) et la page dit pourquoi dans un toast, car le survol n'existe pas sur téléphone. Texte `--color-text-muted`, barré en fort contraste.
- Forme : le cadre rogne les options à sa courbe intérieure (`overflow: clip`) ; pendant qu'une option a le focus clavier, le rognage est levé pour ne pas couper l'anneau et les options des extrémités prennent elles-mêmes cette courbe (`calc(var(--radius-md) - var(--border-width))`).
- Séparateurs : la couleur du cadre vue à travers `gap: var(--border-width)`, entre les options comme entre les lignes ; jamais de bordure sur une option.
- Téléphone : trois options courtes tiennent sur une ligne dès 360 px (sous 24rem, le contrôle prend toute la largeur et les options se la partagent) ; avec le texte agrandi, elles passent à la ligne dans un cadre entier.

### Puce de filtre — classes `.ds-chip`
- Quand : filtrer une liste (jour, bénévole…) ; chaque puce est un bouton à bascule.
- Markup, plusieurs choix d'une même famille : un bloc joint, `<div class="ds-chips ds-chips--joined" role="group" aria-label="Jours"><button type="button" class="ds-chip" aria-pressed="true" aria-label="Samedi">Sam</button>…</div>` (même cadre et mêmes séparateurs que `ds-segmented`, mais plusieurs peuvent être pressés).
- Markup, filtre qui compte : `<button type="button" class="ds-chip ds-chip--warning" aria-pressed="false">À compléter <span class="ds-chip__count">3</span></button>`.
- Pressée : fond clair de l'accent (jaune d'alerte pour `--warning`), gras et barre plate en bas ; soulignée en fort contraste, vraie bordure en couleurs forcées. Aucune icône : la largeur bouge à peine.
- a11y : `<button type="button">` avec `aria-pressed` ; groupe nommé (`role="group"` + `aria-label`) ; cible ≥ 44 px ; retour à la ligne si trop de puces.

### Recherche — classes `.ds-search`
- Quand : chercher dans une liste, dans une `ds-toolbar`. Un formulaire garde `.ds-field` et son libellé visible.
- Markup : `<div class="ds-search"><ds-icon name="search"></ds-icon><input type="search" class="ds-field__input" aria-label="Rechercher une personne ou une activité" placeholder="Personne ou activité"></div>`.
- a11y : `aria-label` obligatoire, car le texte du champ disparaît à la saisie ; ce texte est en `--color-text-muted`. La loupe est décorative et laisse passer les clics.

### Menu — `<ds-menu>`
- Quand : choisir une valeur parmi quelques-unes derrière une icône (tri). Pour deux ou trois vues toujours visibles : `ds-segmented` ; dans un formulaire : la liste déroulante.
- API : attributs `label`, `icon` ; propriétés `options` (`{ value, label }[]`), `value`, `open` (lecture) ; émet `change` (`detail.value`, remonte).
- La **première option est le choix par défaut** : toute autre pose `data-active` (fond clair et barre en bas du bouton).
- a11y : bouton nommé « Trier par : Nom (A → Z) », aussi en infobulle ; `role="menu"` et `menuitemradio`, coche sur le choix actuel ; flèches, Début, Fin, Entrée, Espace ; Échap ferme le menu seul (pas le panneau qui l'entoure) et rend le focus ; Tab, un appui ou un focus ailleurs le ferment.
- Les mêmes options ou une nouvelle valeur ne ferment pas un menu ouvert ; d'autres options, `hidden` ou le retrait de la page le ferment.
- Liste en `--z-overlay`, alignée sur la fin du bouton (sur son début si elle sortait de l'écran), jamais plus large que l'écran. Placer le bouton près d'un bord.

### Section repliable — classes `.ds-disclosure`
- Quand : masquer une liste secondaire (« Indisponibles (3) »).
- Markup : `<details class="ds-disclosure"><summary class="ds-disclosure__summary"><ds-icon name="chevron-down"></ds-icon><span>Indisponibles (3)</span></summary>…contenu…</details>`.
- **Un seul cadre** : une `.ds-list` dans une section repliable perd le sien (un trait la sépare du résumé) ; une section repliable dans un `.ds-list__item` perd aussi le sien, la liste qui la contient sert de cadre.
- a11y : `<details>/<summary>` natifs (clavier et état annoncés par le navigateur) ; le chevron (décoratif) tourne à l'ouverture ; cible ≥ 44 px ; focus visible.

### Liste — classes `.ds-list`
- Markup : `<ul class="ds-list">` ; chaque `<li>` contient un `.ds-list__item` (bouton ou lien, avec `.ds-list__title` et `.ds-list__meta`) et éventuellement `.ds-list__actions` (boutons icône nommés : « Modifier Bar ») ; dernier `<li>` : `<button class="ds-list__add">` (« + Nouveau… »).
- **Ligne statique** : pour une ligne qui n'est qu'une information (ex. l'identité « Camille Admin / Admin » dans « Moi »), `.ds-list__item` se pose sur un `<div>` ; seuls `button.ds-list__item` et `a.ds-list__item` reçoivent pointeur et survol, une ligne statique n'a donc pas l'air cliquable.
- a11y : l'élément principal est un vrai bouton/lien (ou un `<div>` pour une ligne statique, sans rôle ni focus) ; chaque action icône nomme l'élément concerné.

- **Ligne qui ouvre** : `.ds-list__item--open`, sur un `button` ou un `a` `.ds-list__item` qui ouvre une fiche, un panneau ou une page : un chevron dessiné en CSS (`--color-text-muted`), sans texte, donc rien n'est lu. Jamais sur une ligne statique, ni sur une ligne dont le toucher agit tout de suite (ex. affecter une personne) : le chevron tromperait.
- **Texte court sur une ligne** : `.ds-list__item--line`, pour un texte lu d'un coup d'œil (« Sam 18:00–20:00 ») : il garde 11rem, et sur un téléphone les actions passent dessous, ensemble (dans `.ds-list__actions`). Sert aussi aux saisies du compteur (heure et groupe).
- **Ligne avec action** (`.ds-button` ou `.ds-list__actions` directement dans le `<li>`, ou formulaire en `.ds-stack`) : la ligne porte 8 px (`--space-2`) sur ses quatre côtés, dans les deux thèmes ; le texte n'ajoute pas les siens en haut et en bas. Une action qui passe à la ligne s'aligne à la fin. Une ligne sans action garde sa hauteur et son survol pleine largeur.
- **Statuts sous le titre** : `.ds-list__statuses` (un `<span>` dans le `.ds-list__item`, sous le titre et les `.ds-list__meta`) contient un ou plusieurs `ds-status`, côte à côte à `--space-1`, et passe à la ligne : le titre garde la largeur, seule l'action reste à droite.
- **Champ dans une ligne** : un `.ds-list__item` qui contient un `.ds-field` demande 16rem ; sur téléphone, l'action passe dessous. Un `ds-status` y garde sa largeur naturelle.
- **Texte agrandi** : la ligne et ses actions passent à la ligne quand la place manque.
- **Ligne passée** : `.ds-list__item--past` (sur la ligne ; une ligne statique a un `aria-label` terminé par « (passé) », un bouton n'en a pas, il cacherait ce que la ligne montre) estompe le texte avec `--color-text-muted`, jamais avec `opacity` : la paire de contraste reste contrôlée. L'état passé est **aussi écrit** dans un `.ds-list__meta` visible (« Terminé ») : l'estompage n'est qu'un renfort (en thème contraste, `--color-text-muted` vaut `--color-text`).

### Carte — classes `.ds-card`
- Quand : regrouper un contenu mis en avant (ex. « prochain créneau »).
- Markup : `<div class="ds-card"><h3 class="ds-card__title">Dans 20 min</h3><p class="ds-card__text">Bar 18:00–20:00</p><p class="ds-card__meta">Avec Inès, Tom</p><div class="ds-card__actions">…boutons…</div></div>`.
- Surface, bordure, rayon (`--radius-lg`) et espacements en jetons ; contraste `--color-text` et `--color-text-muted` sur `--color-surface` déjà contrôlé. Catalogue : section « Carte ». Des `ds-stepper` côte à côte dans `.ds-card__actions` sont à `--space-5` : plus loin l'un de l'autre que les deux boutons d'un même compteur.

### Chiffres clés — classes `.ds-figures`
- Quand : montrer quelques totaux d'un coup d'œil (ex. « Total / Adultes / Enfants » du compteur d'entrées).
- Markup : `<dl class="ds-figures"><div class="ds-figures__item"><dt class="ds-figures__label">Total</dt><dd class="ds-figures__value">142</dd></div>…</dl>`.
- Grand nombre en jeton (`--font-size-2xl`, gras, `tabular-nums` pour que les chiffres ne dansent pas) ; libellé `--color-text-muted`, nombre `--color-text`, sur `--color-surface` : paires déjà contrôlées dans les deux thèmes. Les éléments se partagent la ligne et passent à la ligne si besoin. Catalogue : section « Chiffres clés ».
- a11y : vraie liste de définitions (`dt` libellé, `dd` valeur) ; pas de région live (les totaux changent au rythme de toute l'accueil, l'annonce serait bavarde).

### Tableau — classes `.ds-table`
- Quand : donner des chiffres ligne par ligne (ex. « Entrées par heure »), notamment la version lisible d'un graphique.
- Markup :
  ```html
  <div class="ds-table-scroll" role="region" aria-labelledby="t-caption" tabindex="0">
    <table class="ds-table">
      <caption id="t-caption">Entrées par heure — Samedi 4 juillet</caption>
      <thead><tr><th scope="col">Heure</th><th scope="col" class="ds-table__num">Adultes</th>…</tr></thead>
      <tbody><tr><th scope="row">14 h–15 h</th><td class="ds-table__num">10</td>…</tr></tbody>
      <tfoot><tr><th scope="row">Total</th><td class="ds-table__num">34</td>…</tr></tfoot>
    </table>
  </div>
  ```
- Chiffres en `tabular-nums` (toute la table), alignés en fin de cellule avec `.ds-table__num` (en-tête de colonne compris) ; ligne de total dans `tfoot`, en gras, séparée par `--color-border-strong`. Surface `--color-surface`, texte `--color-text`, en-têtes de colonne `--color-text-muted` : paires déjà contrôlées. La légende (`caption`) est sur le fond de page (`--color-text` sur `--color-bg`, contrôlée).
- **Écran étroit** : la table garde sa largeur et l'enveloppe `.ds-table-scroll` défile horizontalement ; elle est focalisable (`tabindex="0"`) pour défiler au clavier, et nommée par la légende (`role="region"` + `aria-labelledby`).
- a11y : `caption` obligatoire ; `th scope="col"` pour les colonnes, `th scope="row"` pour la première cellule de chaque ligne (total compris). Catalogue : section « Tableau ».

### Histogramme — `<ds-bar-chart>`
- Quand : montrer une évolution (ex. entrées par heure) en barres empilées de deux séries. **Toujours accompagné d'un `.ds-table`** portant les mêmes chiffres : le graphique est une image résumée, le tableau est la source accessible.
- Markup : `<ds-bar-chart label="Samedi 4 juillet" series="Adultes|Enfants"></ds-bar-chart>` puis `chart.data = [{ label: '14 h', values: [10, 5] }, …]` (`values` : série 1, série 2). Changer `data`, `label` ou `series` redessine.
- Rendu (light DOM) : `<figure class="ds-bar-chart">` avec une légende texte (`ul.ds-bar-chart__legend` : pastille décorative + nom de série) puis l'enveloppe `.ds-bar-chart__scroll` et un `<svg role="img" aria-label="…">`. Résumé : « {label} : pic de {N} entrées à {barre} » (N = somme des deux séries, « 1 entrée » au singulier, la première barre en cas d'égalité) ou « {label} : aucune entrée ». Chaque barre est un groupe de deux `rect` empilés (série 1 en bas), la plus haute occupe toute la hauteur de tracé, les autres en proportion ; le total est écrit au-dessus de chaque barre et son libellé dessous (texte SVG).
- **Jetons seulement** : la géométrie est en attributs SVG, les couleurs (`--color-series-1|2`, `--color-text`, `--color-text-muted`, `--color-border-strong`) passent par des classes (`bar-chart.css`), comme la taille du texte : 12 unités SVG (pas un jeton : le texte grandit avec le graphique, le SVG étant dimensionné en `rem`, 16 unités = 1rem) ; aucun attribut `style`, `fill`, `stroke` ou `font-size`. En couleurs forcées, les séries prennent `CanvasText` et `GrayText`.
- **Écran étroit** : le SVG garde sa taille naturelle (le texte des axes ne rétrécit pas) ; l'enveloppe `.ds-bar-chart__scroll` défile, focalisable au clavier (`tabindex="0"`, `role="group"` nommé par `label`).
- a11y : la couleur n'est jamais seule (légende texte, totaux écrits, tableau) ; aucune animation. Catalogue : section « Histogramme ».

### Panneau latéral — `<ds-drawer>`
- Quand : éditer un élément sélectionné (plein écran sur téléphone).
- Markup : `<ds-drawer heading="Bar">…contenu…</ds-drawer>` ; `drawer.open(opener)`, `drawer.close()` ; émet `close`.
- **Mise en page** : le contenu du panneau utilise `ds-sections` ou `ds-stack` (voir Mise en page et espacement) ; ses titres sont des `h3`.
- **Contenu** : le contenu présent à la connexion va dans le corps du dialog. Pour changer le contenu ensuite (élément sélectionné suivant), utiliser **`drawer.body`** (le corps du dialog) : `drawer.body.replaceChildren(form)`. Par sécurité, un enfant ajouté plus tard directement sur `<ds-drawer>` (`append`, `innerHTML`, `replaceChildren`) est déplacé dans `drawer.body` (un `replaceChildren`/`innerHTML` sur l'hôte remplace le contenu du corps) ; ne jamais aller chercher `.ds-drawer__body` à la main.
- Retiré du DOM alors qu'il est ouvert : il se ferme, rend le focus à l'élément déclencheur et émet `close` une seule fois.
- a11y : `<dialog>` modal titré (`aria-labelledby`), bouton « Fermer », Échap ferme, le focus revient à l'élément déclencheur.

### Toast — `<ds-toaster>`
- Quand : confirmer une action et proposer « Annuler » (au lieu de `confirm()`).
- Markup : un seul `<ds-toaster>` par page ; `toaster.show({ message, actionLabel?, onAction?, durationMs?, onClose?, waitForAction? })`.
- **Dans l'app** : `<app-shell>` porte le `<ds-toaster>` de la page (il annonce notamment « Action refusée » via `shell.notifyRejected()`) ; un écran n'en ajoute pas un second et passe par `shell.notify(message)` (ex. « Crew réinitialisé »).
- **Durée (WCAG 2.2.1)** : un toast **avec action** (« Annuler ») ne disparaît **jamais** tout seul ; il reste jusqu'à ce que l'action soit utilisée, qu'il soit fermé (bouton « Fermer » ou Échap quand le focus est dans le toast) ou remplacé par un autre `show()`. Un toast **sans action** disparaît après `durationMs` (5 s par défaut), minuterie en pause au survol et au focus.
- **Remplacement (par défaut)** : chaque `show()` remplace aussitôt le toast affiché (`onClose('replaced')`), même un toast avec « Annuler » : un retour immédiat (« Crew réinitialisé ») doit se voir tout de suite. « Action refusée » fait exception : il attend (`AppShell.notifyRejected`). Le catalogue le montre (« Afficher un message (démo) » pendant « Supprimer le poste (démo) »).
- **Attente (opt-in, `waitForAction: true`)** : si un toast avec action (sans `waitForAction`) est ouvert, le nouveau ne le remplace pas (l'« Annuler » serait perdu et une suppression différée partirait sur `'replaced'`) : il attend sa fermeture. **Aucun toast en attente n'est perdu** : ils s'affichent l'un après l'autre, dans l'ordre, et un nouveau passe derrière ceux qui attendent encore. Trois usages :
  - un message **sans action** qui arrive **plus tard, de façon asynchrone** (ex. refus d'un `RecordEntry` mis en file, `tellEntryRefusal` dans `src/fest/wireFest.ts` ; refus d'une suppression différée, `PendingDeletions`, qui nomme l'élément : « Poste « Bar » non supprimé : … », car il peut s'afficher juste après le toast d'un autre) ;
  - un **accusé de réception avec sa propre action** (« Léa ajouté·e » + « Voir la fiche », « Tom affecté·e » + « Annuler »). Une fois à l'écran, si rien n'attend, il laisse sa place au toast suivant, accusé ou message (`onClose('replaced')`). Une **suppression différée** ne met donc jamais `waitForAction` : son « Annuler » serait remplacé ;
  - le **résultat ou le refus d'une commande d'un panneau** où une suppression différée peut être encore ouverte (« 2 bénévoles ajouté·es », « Tom est déjà pris sur un créneau qui chevauche. »).

  Sans « Annuler » à protéger ni toast en attente, il s'affiche aussitôt comme les autres. Le catalogue le montre (« Refus arrivé plus tard (démo) »).
- **Fin du toast** : `onClose(reason)` est appelé une seule fois, avec `reason` = `'action'` (après `onAction`), `'dismiss'`, `'replaced'`, `'timeout'` ou `'disconnect'` (un toast `waitForAction` encore en attente quand le toaster est retiré reçoit `'disconnect'` sans s'afficher). Suppression avec « Annuler » : la couche application garde la commande de suppression en attente et l'**envoie quand le toast se ferme pour une autre raison que `'action'`** (fermé, remplacé, retiré) ; sur `'action'`, elle l'abandonne. Pas de délai fixe.
- **Avec un panneau ouvert** : un `<dialog>` modal rend le reste de la page inerte, et aucun `z-index` ne passe au-dessus de la *top layer*. Tant qu'un dialog modal est ouvert (`<ds-drawer>`), le toaster déplace sa région live **dans ce dialog** (au dernier ouvert s'il y en a plusieurs) et la ramène dans `<ds-toaster>` à sa fermeture ; un toast déjà affiché suit le même chemin. Dans un `<ds-drawer>`, le toast a sa propre place **sous le corps du panneau**, qui rétrécit et défile jusqu'au bout : il ne recouvre jamais un champ ni un bouton, et le champ qui a le focus est ramené dans la partie visible. Rien à faire côté écran.
- **Texte agrandi sur téléphone** (moins de 20rem de large) : toast compact, le message puis ses boutons sur une même ligne.
- a11y : région `role="status"` / `aria-live="polite"` permanente ; bouton « Fermer » ; Échap ferme ; le focus revient à l'élément précédent après l'action ou la fermeture. La minuterie est annulée si le toaster est retiré du DOM.

### Barre d'app — classes `.ds-app-bar`
- Quand : en-tête de chaque page de l'app (une seule par page).
- Markup :
  ```html
  <header class="ds-app-bar">
    <a class="ds-app-bar__brand" href="/">Ludinator</a>
    <nav class="ds-app-bar__nav ds-nav" aria-label="Modules">…onglets (voir Onglets)…</nav>
    <div class="ds-app-bar__meta"><span>Édition 2026</span><div role="status"><ds-status tone="warning">Hors ligne : 2 actions en attente</ds-status></div></div>
    <div class="ds-app-bar__actions"><button type="button" class="ds-button ds-button--ghost ds-button--icon"><ds-icon name="user-circle" label="Moi"></ds-icon></button></div>
  </header>
  ```
- `__brand` (marque, lien vers l'accueil, jamais souligné même en fort contraste), `__nav` (onglets, **cachés sous 40rem** : la barre du bas prend le relais), `__meta` (édition + statut de connexion, poussés à droite), `__actions` (boutons icône nommés ; **cachés sous 40rem quand la page a une `.ds-bottom-nav`**, qui porte « Moi »).
- Statut hors ligne : `ds-status tone="warning"` seul — son icône de ton suffit, ne pas y ajouter une seconde icône.
- **Statut annoncé (WCAG 4.1.3)** : la région `<div role="status">` de `__meta` existe **toujours**, dès le premier rendu (vide quand tout va bien). Pour signaler un problème, insérer le `ds-status` dans la région ; quand il disparaît, vider la région. Ne jamais créer la région au moment du changement ni basculer `hidden` sur le badge : seul le contenu de la région change.
- **Collante** : `position: sticky` en haut (`inset-block-start: 0`), fond opaque `--color-surface`, `z-index: var(--z-overlay)` (au-dessus du contenu, sous les toasts ; le panneau modal est dans la *top layer*), hauteur minimale `--app-bar-height`. Le statut de connexion reste donc visible pendant le défilement. `html:has(.ds-app-bar)` reçoit `scroll-padding-block-start: var(--app-bar-height)` pour que le focus et `scrollIntoView` ne s'arrêtent pas sous la barre (WCAG 2.4.11).
- **Élément qui enveloppe la barre** (ex. `<app-shell>`) : lui donner la classe `ds-app-bar-host` (`display: contents`), sinon la barre ne collerait qu'à l'intérieur de cet élément. Dans le catalogue, la démo reste dans le flux (`.ds-cat-section .ds-app-bar { position: static }`).
- a11y : `<header>` (bannière quand il est enfant direct de `<body>`) ; le statut est un texte, pas une couleur ; chaque bouton icône a un nom.

### Onglets — classes `.ds-nav`
- Quand : naviguer entre les modules (Crew | Fest), toujours visibles en haut sur grand écran.
- Markup : `<nav class="ds-nav" aria-label="Modules"><ul class="ds-nav__list"><li><a class="ds-nav__link" href="/" aria-current="page"><ds-icon name="users"></ds-icon><span>Crew</span></a></li>…</ul></nav>`.
- État actif : **uniquement** par `aria-current="page"` (un seul par `nav`) — fond `--color-accent-subtle`, texte `--color-accent-subtle-text` **et** trait épais (`--space-1`) en bas. Jamais la couleur seule. En fort contraste (où `base.css` souligne tous les liens et où le fond subtil vaut la surface), les liens de navigation inactifs ne sont **pas** soulignés : seul l'onglet actif l'est, en plus du trait épais.
- a11y : vrais liens `<a href>` ; `nav` nommé ; cibles ≥ `--target-min`.

### Barre du bas — classes `.ds-bottom-nav`
- Quand : navigation principale sur téléphone (sous 40rem) : Crew, Fest, Moi.
- Markup : `<nav class="ds-bottom-nav" aria-label="Navigation principale"><a class="ds-bottom-nav__item" href="/" aria-current="page"><ds-icon name="users"></ds-icon><span>Crew</span></a>…<button type="button" class="ds-bottom-nav__item"><ds-icon name="user-circle"></ds-icon><span>Moi</span></button></nav>`.
- Affichée seulement sous 40rem, fixée en bas (`z-index: var(--z-overlay)`), hauteur **minimale** `--bottom-nav-height` (`min-block-size` : la barre grandit si seul le texte est agrandi, WCAG 1.4.4) ; `body:has(.ds-bottom-nav)` reçoit `padding-block-end: var(--bottom-nav-height)` pour que le bas de page reste atteignable, et `html:has(.ds-bottom-nav)` reçoit `scroll-padding-block-end: calc(var(--bottom-nav-height) + var(--space-4))` pour que le focus et `scrollIntoView` s'arrêtent au-dessus de la barre au lieu de dessous (WCAG 2.4.11 ; sur `html`, le défileur racine, pas sur `body`). Icône au-dessus du libellé, cibles `--target-large`. Actif : même règle que les onglets (`aria-current="page"`, fond + trait épais en haut). Fort contraste : bordure supérieure `--border-width` `--color-border-strong`, seul l'élément actif est souligné. Sous 40rem, `body:has(.ds-bottom-nav)` remonte aussi la région des toasts au-dessus de la barre (`calc(var(--bottom-nav-height) + var(--space-4))`) pour qu'un toast ne masque jamais Crew / Fest / Moi (WCAG 2.4.11), et cache `.ds-app-bar__actions`.
- Éléments : `<a>` pour une page, `<button type="button">` pour une action (« Moi » ouvre un panneau).
- **Tout élément fixé en bas de l'écran doit porter `ds-clear-bottom-nav`** : sous 40rem, quand la page a une barre du bas, `body:has(.ds-bottom-nav) .ds-clear-bottom-nav` le remonte au-dessus de la barre (`inset-block-end: calc(var(--bottom-nav-height) + var(--space-4)) !important`), comme la région des toasts, pour qu'il ne masque jamais Crew / Fest / Moi (WCAG 2.4.11). Le `!important` (avec une spécificité supérieure) l'emporte sur les utilitaires du type `.bottom-0 { bottom: 0 !important }` de Bootstrap ; `inset-block-end` et `bottom` désignent la même propriété en écriture horizontale.
- a11y : libellé texte toujours visible (l'icône est décorative) ; `nav` nommé, distinct de celui des onglets.
- Catalogue : la démo est placée dans un cadre `.ds-cat-device` (catalogue.css) qui la remet dans le flux et l'affiche à toute largeur ; dans l'app, elle reste fixée et réservée au téléphone.

## Garde-fous (tests)

| Test | Ce qu'il protège |
|---|---|
| `tokens/tokens.test.ts` | Chaque thème définit tous les tokens ; chaque paire de contraste déclarée passe (4.5:1 texte, 3:1 interface) dans les deux thèmes. |
| `tokens/generateCss.test.ts` | `tokens.generated.css` est à jour avec `tokens.ts` (sinon : `npm run tokens`). |
| `tokensOnly.test.ts` — couleurs | Aucune couleur littérale (`#…`, `rgb()`, `hsl()`) dans `base.css`, `components/**/*.css`, `catalogue/catalogue.css`, et `keycloak/themes/ludinator/login/resources/css/login.css`. |
| `keycloakTheme.test.ts` | `ds.css` du thème Keycloak est à jour : échoue si les tokens, `base.css` ou les briques bouton, champ, notice, page et mise en page changent sans `npm run keycloak-theme`. |
| `tokensOnly.test.ts` — `var()` | Chaque `var(--nom)` utilisé dans ces fichiers existe dans `tokens.generated.css` (attrape les fautes de frappe, qui échoueraient silencieusement dans le navigateur). |
| `tokensOnly.test.ts` — `[hidden]` | `base.css` force `display: none` sur `[hidden]`, même sur une brique qui fixe son `display`. |
| `tokensOnly.test.ts` — `z-index` | Aucun `z-index` numérique en dur : uniquement `--z-raised`, `--z-overlay`, `--z-toast`. |
| `tokensOnly.test.ts` — marges | Aucune marge verticale externe non nulle dans `base.css`, les briques, le catalogue et `login.css` : seul un élément de brique (`.ds-x__y`) peut s'espacer ; seule exception, `.ds-visually-hidden` (`-1px`). |
| `tokens/tokens.test.ts` — rem | Espacements, tailles de texte, cibles et hauteurs de barres en `rem` : ils suivent la taille de texte du navigateur. |
| `catalogue/catalogue.test.ts` | Catalogue sans violation axe, sans attribut `style`, une pastille (et une règle CSS) par token de couleur, chaque icône et chaque variante présentes ; chaque `.ds-field` a un seul `.ds-field__error`, région live permanente reliée par `aria-describedby` ; navigation : liens nommés, un seul `aria-current="page"` par `nav`, `nav.css` contient l'état actif, le point d'arrêt 40rem, `var(--z-overlay)`, la réserve `padding-block-end`, la marge de défilement `scroll-padding-block-end` sur `html`, la hauteur minimale (jamais fixe) de la barre du bas, les toasts remontés et les actions de la barre cachées sous 40rem, et seul l'actif souligné en fort contraste ; `app-bar.css` : barre collante, opaque, `--z-overlay`, `--app-bar-height`, `scroll-padding-block-start` sur `html`, `.ds-app-bar-host` en `display: contents` ; `page.css` : `.ds-page` centrée, `--page-max-width`, marge intérieure en token, section « Page » (démo en `div`) ; section « Mise en page » (section avec en-tête, barre d'outils et liste, champ avec son bouton) ; variante de confirmation en ligne présente ; `list.css` : pointeur et survol réservés à `button`/`a.ds-list__item` (ligne statique). |
| `catalogue/catalogue.test.ts` — puce, section repliable, zone de texte | Sections « Puce de filtre » (jours joints, `--warning` avec son nombre, sans icône, groupes nommés), « Menu » (choix par défaut, autre choix), « Section repliable » (`details > summary` + chevron), « Zone de texte » ; `chip.css` : cible `--target-min`, gras si pressée ; `disclosure.css` : marqueur natif masqué, chevron tourné ouvert ; `field.css` : `textarea` de 6 lignes minimum. |
| `catalogue/catalogue.test.ts` — chiffres clés | Section « Chiffres clés » (`dl.ds-figures`, `dt`/`dd` par élément) ; `figures.css` : surface et bordure en jetons, libellé `--color-text-muted`, nombre `--font-size-2xl` en `tabular-nums`, marge du `dd` remise à zéro. |
| `catalogue/catalogue.test.ts` — tableau, histogramme | Section « Tableau » (`caption`, `th scope="col"` / `scope="row"`, total en `tfoot`, cellules `.ds-table__num`, enveloppe `.ds-table-scroll` focalisable et nommée par la légende) ; `table.css` : `border-collapse`, `tabular-nums`, surface en jeton, nombres alignés en fin, total en gras ; section « Histogramme » (deux séries, légende texte, résumé « pic de … ») ; `bar-chart.css` : séries en `--color-series-1|2`, texte d'axe en 12 unités SVG (grandit avec le graphique) / `--color-text-muted`, enveloppe qui défile, aucune animation ; `DsBarChart` enregistré par `index.ts`. |
| `components/reflow.test.ts` | Tailles des titres en jetons, repli avec le texte agrandi (titres, segmented, listes, chiffres clés, stepper, toast, grilles du catalogue, message), séparateurs du segmented, marges des lignes avec action, champ et statut dans une ligne, chevron de `.ds-list__item--open`, rangée `.ds-list__statuses`, `ds-status` resserré, compteurs côte à côte dans une carte. |
| `components/layout.test.ts` | Écarts des briques de mise en page, conteneurs vides (régions live épargnées), largeur naturelle dans une pile, erreur de champ vide sans place, `ds-field__row`, `.ds-notice-slot` porteur de la gouttière (aucune dans une `.ds-page`), import par `index.css`. |
| `tokens/tokens.test.ts` — séries | Chaque série ≥ 3:1 contre `--color-surface` et `--color-bg`, et les deux séries ≥ 1,5:1 entre elles, dans les deux thèmes. |
| `components/DsBarChart.test.ts` | Barres empilées proportionnelles, résumé exact (singulier, égalité, aucune entrée), légende, aucun attribut `style`/`fill`/`stroke`/`font-size`, enveloppe focalisable, axe sans violation. |
| `src/shared/separators.test.ts` | Aucun tiret cadratin ni « · » entre deux infos dans un texte affiché (pages, composants, catalogue, connexion) : virgule, deux-points ou `ds-parts`. Le point de « inscrit·e » reste. Les entités, les échappements et les `.css` sont contrôlés aussi. |
| Tests des briques (`components/*.test.ts`) | Rôles, noms accessibles, clavier, retour du focus, minuteries. |

## Ajouter un token

1. Test d'abord (`tokens.test.ts`) : la valeur attendue et, pour une couleur, la paire de contraste qui la concerne.
2. Ajouter le token dans `tokens.ts` — pour une couleur : dans `ColorToken` **et** dans les deux thèmes, plus la paire dans `contrastPairs` (`kind: 'text'` → 4.5, `kind: 'ui'` → 3).
3. `npm run tokens` pour régénérer le CSS.
4. Couleur : ajouter la règle de pastille `[data-token="…"] .ds-cat-chip` dans `catalogue/catalogue.css` (un test l'exige).
5. Documenter le token ici.

## Ajouter une brique

1. Vérifier qu'aucune brique existante ne couvre le besoin.
2. Tests d'abord (`components/DsX.test.ts`) : rôles, nom accessible, clavier, focus, états.
3. Implémenter : Web Component light DOM (`DsX.ts`) ou classes CSS documentées, avec un `components/x.css` n'utilisant que des tokens ; l'importer dans `index.css` (et `index.ts` pour un composant). Aucune marge verticale externe : c'est le conteneur qui espace.
4. Ajouter une section au catalogue (`catalogue/catalogue.ts`) montrant chaque état ; vérifier les deux thèmes dans `/design-system.html`.
5. Documenter la brique ici (quand l'utiliser, markup minimal, attributs a11y obligatoires).
