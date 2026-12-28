# Tri en icône et filtres redessinés : design (court)

Date : 2026-12-28. Suite de `2026-12-26-ui-spacing-revision-design.md`, dont les règles restent valables sauf ce qui est changé ici (objectifs 5 et 6 : la place et la forme du tri et des filtres).

## Intention

L'utilisatrice veut que le tri soit une icône cliquable avec un menu déroulant, et que les filtres de jour et « À compléter » soient plus jolis. Elle a comparé trois maquettes cliquables et choisi la A.

## Approches comparées

- **A. Une ligne compacte (choisie)** : jours en un seul bloc, « À compléter » à côté, recherche et icône de tri. Tout est visible, un clic par filtre, plusieurs jours possibles. Sur les écrans étroits, « À compléter » peut passer à la ligne.
- **B. Un bouton Filtres** : filtres rangés dans un menu, actifs affichés dessous. Plus calme sans filtre, mais deux clics pour changer de jour.
- **C. Des onglets par jour** : le nombre à compléter sur chaque jour. Un seul jour à la fois, trois lignes, serré sur téléphone.

## Ce qu'on voit

```
Téléphone                          Ordinateur
[Ven|Sam|Dim] [À compléter 2]      [Ven|Sam|Dim] [À compléter 2] [⌕ Rechercher      ] [⇅]
[⌕ Rechercher          ] [⇅]
```

| Écran | Jours | À compléter | Recherche | Tri |
|---|---|---|---|---|
| Crew, Postes | oui | oui | oui | Nom (A → Z), À compléter d'abord |
| Crew, Bénévoles | non | non | oui | Nom (A → Z), Moins d'heures d'abord, Plus d'heures d'abord, Conflits d'abord |
| Crew, Déroulé | oui | oui | oui | non |
| Fest, Programme | oui | non | oui | non |
| Fest, Fréquentation | oui, un seul à la fois | non | non | non |

- **Jours** : un bloc aux boutons joints. Choisi : fond clair de l'accent, texte en gras, barre en bas. Aucun jour choisi = tous les jours, comme aujourd'hui.
- **À compléter** : bouton blanc avec le nombre dans une pastille ; actif, il devient jaune, en gras, avec une barre en bas. Plus d'icône, ni triangle ni coche : la largeur bouge moins.
- **Recherche** : loupe dans le champ. Le texte « Rechercher » passe dans le champ ; dans Fest, « Personne ou activité ». Le nom complet reste donné aux lecteurs d'écran.
- **Tri** : bouton carré de 2.75rem avec l'icône ⇅, collé à droite de la recherche. Il ouvre « Trier par » avec une coche sur le choix actuel. Il est coloré quand le tri n'est pas « Nom (A → Z) ». Son nom accessible et son infobulle disent le tri actuel : « Trier par : Nom (A → Z) ».

## Comportement du menu

- S'ouvre au clic, à Entrée, à Espace ou à la flèche bas ; le focus va sur le choix actuel.
- Flèches haut et bas, Début et Fin pour se déplacer ; Entrée ou Espace pour choisir. Choisir ferme le menu et rend le focus au bouton.
- Échap ferme sans rien changer et rend le focus au bouton. Tab ou un clic ailleurs ferme aussi.
- Une mise à jour reçue du serveur ne ferme pas un menu ouvert et ne déplace pas le focus.
- Il ne sort jamais de l'écran, même à 20rem de large ou avec le texte agrandi.

## Ce qui ne change pas

Les choix de tri, le tri mémorisé par appareil, « À compléter » actif par défaut pour un·e admin, les filtres non mémorisés, le calcul du nombre, les droits. Rien côté serveur ni dans le domaine.

## Contraintes

- Tout passe par le design system : un composant de menu (réutilisable plus tard par l'espace admin), les jours joints, la pastille de nombre, le champ de recherche avec loupe, le bouton icône. Chacun avec tests d'abord, paires de contraste, section du catalogue et `docs/design-system.md`.
- L'état actif ne repose jamais sur la couleur seule. Contraste élevé et couleurs forcées couverts. Cibles de 2.75rem au moins.
- Fest n'importe rien de Crew : ce qui est commun aux deux barres va dans `src/shared/` ou le design system.
- Ni tiret cadratin ni point médian comme séparateur dans les textes.

## Hors sujet

Le tri dans Fest, de nouveaux critères de tri ou filtres, l'espace admin.

## Mes choix, à corriger au besoin

1. **Fréquentation (Fest)** prend aussi le bloc de jours, pour que les jours aient la même allure partout.
2. Les jours restent « Ven, Sam, Dim », sans la date, pour tenir sur une ligne au téléphone. Dans Fréquentation, la date reste, comme aujourd'hui.
3. Le mot « Rechercher » n'est plus écrit au-dessus du champ, comme sur la maquette. Il disparaît donc pendant la saisie ; la loupe reste.

## Laissé à la réalisation

Noms des classes et du composant, découpage des fichiers, ordre des tâches, à fixer dans le plan.
