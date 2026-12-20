# Comptes Crew — points reportés

Ce sont les points relevés pendant les relectures du plan `docs/superpowers/plans/2026-12-11-crew-accounts.md`. Aucun n'empêche la démo, mais chacun mérite une décision.

## À traiter dans une tâche dédiée

- **Le contrôle d'homonyme de `CreateVolunteer` ne se déclenche jamais.** Ce bug existait avant ce plan. Le contrôle compare `v?.name?.value`, alors que la projection ne contient que des objets simples `{ id, name }`, donc la valeur est toujours `undefined`. De plus, la création faite par `LinkAccount` contourne ce contrôle. Il faut corriger les deux et décider si un `LinkAccount` qui crée un bénévole refuse un homonyme.
- **Pas de longueur maximale pour le nom d'un bénévole.** Le nom est seulement nettoyé des espaces au début et à la fin, et accepté dès qu'il n'est pas vide. Un `LinkAccount` avec un `accountName` de 5000 caractères est accepté. Proposition : limiter `VolunteerName` à 100 caractères (comme `personName` côté Fest) et réduire les espaces multiples à un seul.
- **résolu** (b1423a6 : succès idempotent `duplicate: true`). **Rejouer une commande déjà stockée renvoie une erreur.** Si l'accusé de réception s'est perdu et que la file hors ligne rejoue la commande avec le même id, la réponse est `ok:false` avec le message SQLite brut « UNIQUE constraint failed ». Aucun doublon n'est créé, mais après un `grantStaff` réussi l'interface affiche « Accès donné, mais le lien au bénévole a échoué. » Il faudrait répondre `ok:true` quand l'id est déjà connu. Ce problème concerne toutes les commandes.

## Sécurité et déploiement (à documenter)

- **Droit large du compte technique.** `manage-users` permet, en cas de fuite du secret, de donner le rôle admin, de réinitialiser des mots de passe ou de supprimer des comptes. Rien de plus étroit n'existe sans les permissions fines de Keycloak. Le compte technique a aussi `view-realm`, en lecture seule, ajouté au cas où `/roles/{r}` l'exige. Il faudra vérifier en démo si on peut le retirer.
- **Usurpation par le nom.** Quelqu'un qui s'inscrit sous le nom « Léa Martin » verra le bénévole Léa présélectionné dans la liste en attente. L'admin voit l'identifiant de connexion sur la ligne ; c'est à lui de vérifier. Ce point est à mentionner dans la documentation admin.
- **Adresse de Keycloak côté serveur.** L'annuaire appelle Keycloak via `KEYCLOAK_URL`, qui est l'adresse publique. Un déploiement qui veut passer par une adresse interne aura besoin d'un réglage séparé.
- **Rôles hérités.** Le rôle n'est lu que dans les attributions directes du realm. Un rôle obtenu via un groupe ou un rôle composite fait apparaître le compte « en attente ».

## Petites corrections

- `normalizeName` utilise `\p{Diacritic}`, qui retire aussi les caractères isolés ^, ` et ¨. Il faudrait plutôt `\p{M}` après NFD. Il manque aussi des tests pour la tabulation, l'espace insécable et la chaîne vide. Un nom de compte vide correspondrait à un bénévole au nom vide, ce qui est inaccessible aujourd'hui.
- Projection `AccountLinked` : elle devrait aussi retirer les autres liens du même `volunteerId` au moment du rejeu (aujourd'hui, cet invariant n'est garanti que par le gestionnaire de commandes). Un bénévole inconnu lève `Error` au lieu de `ValidationError`.
- `KeycloakUserDirectory` :
  - la forme du rôle n'est pas validée avant le POST : un corps `null` donne `[null]`, que Keycloak refuse ;
  - le filtre sur le préfixe `service-account-` masquerait un vrai compte qui porterait ce nom.
- Routes HTTP :
  - `MAX_TOKEN_LENGTH` est importé depuis `ConnectionGateway`, il faudrait un module de constantes partagé ;
  - la garde contre les segments `.` et `..` est inaccessible, car Bun normalise déjà l'URL ; c'est l'annuaire qui protège réellement ;
  - les variantes avec paramètres de requête et barre oblique finale ne sont pas testées.
- `HttpAccountsApi.list()` ne valide pas chaque compte reçu.
- Liste déroulante du design system :
  - flèche jamais vue dans un vrai navigateur (à vérifier en démo) ;
  - propriétés physiques (`padding-right`), alors que le reste du design system utilise des propriétés logiques.
- `<admin-accounts>` :
  - une diffusion Crew reconstruit la vue et ferme une liste déroulante ouverte ;
  - hors ligne, les boutons restent désactivés sans message jusqu'à la reconnexion ;
  - `chosenVolunteerId` modifie l'état pendant le rendu ;
  - la mise en page de `ds-field` dans une ligne de `.ds-list` n'a pas encore été vue en navigateur.
