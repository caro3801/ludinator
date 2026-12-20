# Keycloak et rôles (phase 4) : points différés

La relecture finale de la branche `ux-keycloak` et les relectures de chaque tâche ont laissé de côté les points ci-dessous. Aucun ne bloque la fusion. Ils sont classés du plus utile au moins utile.

## Sécurité et robustesse
- **Pas de CSP.** Une politique de sécurité de contenu, sans scripts `unsafe-inline`, sur les pages que sert le serveur Bun compléterait l'échappement HTML ajouté dans la vague finale.
- **en partie résolu** (sous-compteurs supprimés, 0326ff7 ; lieu et créneaux Fest contrôlés dans `festPayloads.ts` ; restent 12 actions admin Crew et 4 Fest). **Actions admin non validées au runtime.** Les commandes réservées à l'admin (Crew ; Fest Create/Rename/AddSlot/SubCounter) n'ont pas de contrôle de forme du payload à l'exécution. Seules les six actions Fest ouvertes au staff en ont un. L'affichage, lui, est échappé partout.
- **Ré-authentification sans délai.** Un socket déjà identifié dont la ré-authentification échoue ne reçoit pas de nouveau délai de 10 s. Il reste borné par le plafond de 5 tentatives.
- **Files hors ligne jamais nettoyées.** La file d'un autre compte (`ludinator:queue:<sub>`) reste dans le localStorage après sa déconnexion, sur un appareil partagé.
- **Pas de rafraîchissement anticipé du jeton.** À chaque expiration (5 min), le badge de synchronisation passe brièvement à hors ligne. `sendNow` relance une fois, ce qui évite le faux échec de réinitialisation.
- **Requête HEAD.** `HEAD /auth-config.json` tombe sur la réponse par défaut.
- **Realm non encodé.** Le realm n'est pas encodé dans l'URL de l'émetteur et du JWKS. La valeur vient de la configuration de l'exploitant.
- **Double acquittement.** Il reste possible si `snapshots()` ou la reconstruction lèvent une erreur après un acquittement positif. C'était déjà le cas avant dans `CommandDispatcher`.
- **résolu** (6a98f41 : la réinitialisation est un événement, rien n'est supprimé). **`ResetModule` supprime des événements** (`clearModule`). C'est contraire à la règle de l'event sourcing. C'est la décision 10 du plan, hors périmètre.

## Client
- **résolu** (a69d556, 289bdb6 : `planning/refusals.ts`, inconnu → « Action impossible. »). **Message brut côté Crew.** `src/crew/crew.ts` peut encore afficher `err.message` brut, y compris `forbidden`. C'est sans doute inatteignable, puisque le staff voit Crew en lecture seule.
- **`startApp` appelé deux fois.** Les écouteurs sont dupliqués et une courte fenêtre reste non surveillée. La règle est une seule app par page.
- **Le message bloquant peut reprendre le focus** si le même problème est signalé une seconde fois. Il ne peut pas non plus prendre le focus tant que le panneau « Moi » est ouvert.
- **Réinitialisation et coupure.** Si la connexion tombe avant l'acquittement, le message d'échec s'affiche alors que la réinitialisation a pu avoir lieu. L'état diffusé ensuite montre le vrai résultat.
- **Ancienne file d'attente.** Les commandes de l'ancienne file non rattachée à un compte (`ludinator:queue`) sont abandonnées une fois, sans prévenir.
- **Compteur de nouvelles tentatives.** `#flushQueue` incrémente `retries` sur `auth-refused`. C'est sans effet tant que `retries` ne sert pas de plafond.
- **Rôle dupliqué.** Le type `Role` est redéclaré dans le domaine du shell, à cause du test de garde sur les dépendances. `tsc` détecte la plupart des écarts.
- **Pas de test de garde de dépendances** pour `src/auth/domain`, `src/server/auth/domain` et `src/shared/auth`. Les imports sont propres aujourd'hui.

## Design system et textes
- **Ponctuation française.** Il manque les espaces insécables avant `: ? !` et dans « », et l'apostrophe n'est pas la même partout (’ ou '). Il faut une règle commune, des constantes et un test de garde.
- **Icône du message d'erreur.** Le message `--danger` utilise l'icône `close` (X), qu'on peut prendre pour un bouton de fermeture. Il lui faut une icône dédiée.
- **Messages sans teinte de fond.** Le message `--danger` n'a pas de surface teintée. Les paires de contraste bordure/focus sur `color-accent-subtle` ne sont pas déclarées.
- **Niveau de titre.** Le message bloquant du shell n'a pas de `h1` quand il remplace la page. Il faut choisir le niveau de titre de la brique.
- **résolu** (618adf5 : `fest.html` réécrit). **Colonne vide pour le staff.** L'onglet « Activités » de Fest laisse une colonne `col-md-4` vide. L'attribut `style` hérité de Bootstrap reste à `fest.html:103`. Les deux sont à traiter avec la migration de Fest.
- **README à jour.** L'introduction du README dit encore « sans compte ni connexion ».
