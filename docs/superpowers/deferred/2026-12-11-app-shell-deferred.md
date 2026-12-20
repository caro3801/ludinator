# Shell d'app — points reportés

Plan : `docs/superpowers/plans/2026-12-11-app-shell-navigation.md` (branche `ux-shell`). Relectures par tâche + relecture finale (4 angles, contre-vérifiée). Rien de bloquant ; à trier avant ou pendant les plans suivants.

## Déploiement

- **Réinitialiser Crew et Fest** depuis `/admin.html` : tant que ce n'est pas fait, le planning et le journal d'entrées existants gardent `edition-2024` (spec §4.10, « repartir de zéro »).

## Accessibilité

- **résolu** (c102361 : `/update.html` n'existe plus, redirigé vers `/`). L'onglet Crew porte `aria-current="page"` sur `/update.html` alors qu'il mène à `/`. À revoir avec les rôles (l'édition devient un mode de la page Crew).
- **en partie résolu** (`<main class="ds-page">` partout, 70b300f ; reste le lien d'évitement). Pas de `<main>` ni de lien d'évitement sur les pages existantes (WCAG 2.4.1) : à ajouter lors de la migration des écrans Crew/Fest.
- Le retour à la normale de la connexion n'est pas annoncé ; les changements pendant que le panneau « Moi » est ouvert non plus.
- **en partie résolu** (Admin passe par `startApp` et le badge du shell, c102361 ; reste le repère « vous êtes ici »). Page Admin : pas de repère « vous êtes ici » dans la navigation, pas d'indicateur hors ligne (AdminPanel garde sa propre connexion jusqu'au plan Keycloak).
- Marges de défilement fixes (64 px haut et bas) : si la barre du haut passe sur deux lignes ou si le texte est agrandi, un élément focalisé peut être partiellement masqué (il faudrait un ResizeObserver).
- Anneau de focus des éléments de la barre du bas en partie hors écran (bords) : `outline-offset` négatif.
- Survol « collant » sur écran tactile : envelopper les `:hover` de la navigation dans `@media (hover: hover)`.
- Pas de prise en compte des zones sûres (`safe-area-inset`) sur iPhone.

## Comportement

- Au retour du réseau avec une file d'attente, « Hors ligne » peut rester affiché pendant la vidange (chaque accusé relance le délai d'une seconde) : afficher « Synchronisation » tout de suite quand on passe de hors ligne à connecté.
- Si `<app-shell>` est déplacé dans le DOM pendant un délai en cours, le badge reste vide jusqu'au prochain événement (aucune page ne le fait).
- Le port `ConnectionStatusSource` n'a pas de désabonnement (la source remplacée est ignorée, mais sa fermeture reste en mémoire).
- Thème appliqué par un module différé : bref flash du thème par défaut possible au chargement.
- **résolu** (écrans refaits dans `.ds-page` : Crew 70b300f, Fest 618adf5). Espacement sous la barre sur Crew et Fest (l'ancienne marge `mb-4` de la navbar a disparu) : sera repris avec les écrans.
- **résolu** (0326ff7 : `FestEntryCounter` supprimé). La carte flottante Fest relevée au-dessus de la barre du bas peut recouvrir du contenu ; elle sera refaite dans le plan Fest.

## Rigueur du design system

- `.ds-clear-bottom-nav` absent du tableau des garde-fous et du catalogue.
- Le catalogue reçoit lui aussi les marges de défilement et le `padding` bas sous 40rem (sans effet gênant).
- Le badge de démonstration du catalogue est en permanence dans une région `role="status"`.
- La règle globale `[hidden] { display: none !important }` l'emporterait sur une règle `display` d'une page hors design system (aucun cas trouvé).
- Tests CSS par lecture de texte (jsdom n'applique ni media queries ni `:has`) : le test « cache les onglets sous 40rem » ne vérifie que la présence de `40rem`.
- Domaine : la table des chemins duplique les `href` de `NAV_ITEMS` ; une `queueLength` négative tombe dans le cas « pas de file ».
