# Points différés — suppression de Mioum et design system

Date : 2026-12-11 · Branche fusionnée : `ux-redesign` · Plan : `docs/superpowers/plans/2026-12-10-mioum-removal-and-design-system.md`

Points relevés par les relectures (par tâche et relecture finale multi-angles) et volontairement laissés pour plus tard. À trier avant le plan « shell ».

## À traiter avant les écrans Crew / Fest

- **`ds-drawer` : remplacer le contenu de l'hôte (`innerHTML` / `replaceChildren`) pendant que le panneau est ouvert lui fait perdre son caractère modal** (le `<dialog>` sort de la top layer : plus de fond, plus d'Échap, plus de piège à focus). En attendant : toujours passer par `drawer.body` quand le panneau est ouvert. Correctif suggéré : après ré-insertion, `dialog.close()` puis `showModal()` si le panneau était ouvert (+ test en navigateur réel).
- **Accent du thème fort contraste éclairci** de `#2a1fc9` à `#4a40e0` pour que le focus noir atteigne 3:1 sur l'accent (texte blanc sur accent : 9,82 → 6,77). Alternative : revenir à `#2a1fc9` et utiliser un focus jaune en fort contraste.
- **résolu** (994a33d : `initTheme`, `getThemePreference`, `THEME_LABELS`). **L'entrée `index.ts` n'expose pas encore l'API de bascule de thème** dont le shell aura besoin (aujourd'hui seulement dans le catalogue).

## Accessibilité

- `ds-status` masque l'icône aux lecteurs d'écran : ils n'entendent que « 1 / 3 » sans le sens (incomplet / complet). Ajouter un texte masqué visuellement selon le ton.
- Après « Annuler » dans un toast, le focus peut se perdre dans le parcours supprimer → annuler (l'élément supprimé puis restauré n'existe plus).
- `ds-segmented` : une option désactivée peut être sélectionnée aux flèches, et le groupe n'est alors plus atteignable au Tab ; pas de test d'option désactivée.
- Toast fixe en bas : peut recouvrir l'élément focalisé (WCAG 2.4.11).
- Contour de focus noir < 3:1 sur les fonds danger et les fonds au survol (le halo reste visible).
- `ds-stepper` avec `min == max` : les deux boutons sont désactivés et le focus tombe sur `body`.
- Toast affiché dans la même tâche que l'ouverture d'un panneau : la région live est déplacée et remplie en même temps, certains lecteurs d'écran peuvent ne pas l'annoncer.

## Robustesse des composants

- `ds-drawer` : un glisser commencé dans le panneau et relâché sur le fond ferme le panneau.
- `ds-drawer` : pas d'animation de fermeture ; test de réouverture seulement via la fermeture native, pas via `drawer.close()`.
- `ds-segmented` : retirer l'option sélectionnée change la valeur sans événement `change` ; pas de test.
- `ds-stepper` : valeurs décimales non arrondies ; `min > max` non testé.
- `ds-toaster` : plusieurs panneaux ouverts → la région va dans le dernier dans l'ordre du document, pas le dernier ouvert ; l'observateur surveille tout le document ; `previousFocus` capturé seulement via `relatedTarget`.
- `ds-segmented` : `aria-label` vide si pas de `label` ; le gras de l'option sélectionnée fait bouger la largeur.

## Rigueur du design system

- Pas de niveau « primitives » de palette (le spec §4.8 prévoyait primitives → sémantiques).
- Garde-fou couleurs : ignore les noms de couleurs (`red`, `white`) ; liste blanche locale des variables trop permissive ; quelques tailles littérales restent (ex. `28rem`, `40rem` des media queries).
- Documentation : le fort contraste est décrit « noir sur blanc » alors que les surfaces accent restent bleues.
- Catalogue : les valeurs hex des pastilles affichent toujours le thème normal ; certains états stylés ne sont pas montrés.
- Fonds « attention » / « succès » légèrement teintés en fort contraste (`#fff8d6`, `#e6f9ec`), conformes AA.
- ~~Conteneur d'erreur de champ toujours présent → un petit espace vide sous chaque champ.~~ **Résolu** : le conteneur vide annule l'écart de la colonne et `.ds-field` n'a plus de marge.
- `--z-overlay` défini mais pas encore utilisé (réservé aux barres et menus).
