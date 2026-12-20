# Tri des points reportés avant le festival

Date : 2026-12-20 · `main` = `573b7b7` (1462 tests client, 359 tests serveur, tous verts).

Les 9 docs de `docs/superpowers/deferred/` contiennent **197 points** (lignes `- ` de premier niveau ; les sous-puces suivent leur point). Chaque point a été comparé au code actuel et rangé dans une seule catégorie :

| Catégorie | Points |
|---|---|
| Déjà corrigé (commit cité, marqué « **résolu** » dans le doc d'origine) | 8 |
| En partie corrigé (le reste est rangé dans « Plus tard ») | 3 |
| Information ou déjà tranché (rien à faire) | 28 |
| **Avant le festival** | 7 (6 sujets) |
| Plus tard | 151 |
| **Total** | **197** |

Identifiants : `AS` app-shell, `CA` crew-accounts, `MS` crew-my-slots, `PA` crew-planning-admin, `DS` design-system, `KR` keycloak-roles, `FA` fest-attendance, `FE` fest-entries, `FP` fest-programme ; le numéro est le rang du point dans son doc.

## Déjà corrigé

| Point | Preuve dans le code |
|---|---|
| AS-2 `aria-current` sur `/update.html` | La page n'existe plus : `server.ts` redirige `/update.html` vers `/` (301) ; `navigation.ts` ne connaît que `/`, `/index.html`, `/fest.html` (c102361). |
| AS-14 espacement sous la barre sur Crew et Fest | Écrans refaits dans `<main class="ds-page">` (Crew 70b300f, Fest 618adf5). |
| AS-15 carte flottante Fest | `FestEntryCounter` supprimé (0326ff7), remplacé par `<entry-counter>`. |
| CA-3 rejouer une commande déjà stockée | Succès idempotent `{ id, ok: true, duplicate: true }` dans `CommandDispatcher` (b1423a6). |
| DS-3 API de thème absente d'`index.ts` | `initTheme`, `getThemePreference`, `THEME_LABELS` exportés (994a33d). |
| KR-9 `ResetModule` supprime des événements | Réinitialisation = événement + coupure par rowid, `clearModule` retiré (6a98f41). |
| KR-10 message brut côté Crew | `crew.ts` n'affiche plus `err.message` ; `planning/refusals.ts` traduit, inconnu → « Action impossible. » (a69d556, 289bdb6). |
| KR-22 colonne vide et `style` dans `fest.html` | `fest.html` réécrit, plus de `col-md-4` ni d'attribut `style` (618adf5). |

## En partie corrigé

| Point | Corrigé | Reste (→ Plus tard) |
|---|---|---|
| AS-3 | `<main class="ds-page">` sur toutes les pages (70b300f) | pas de lien d'évitement |
| AS-5 | la page Admin passe par `startApp` et le badge du shell (c102361) | pas de repère « vous êtes ici » pour Admin dans la navigation |
| KR-2 | actions de sous-compteurs supprimées (0326ff7) ; `festPayloads.ts` contrôle les modifications admin de lieu et de créneau | 12 actions admin Crew (`CreateVolunteer`, `CreatePost`, `AddSlotToPost`, `AssignVolunteer`…) et 4 Fest (`CreateActivity`, `UpdateActivityName`, `AddSlotToActivity`, `ErasePersonNames`) sans contrôle de forme du payload |

## Information ou déjà tranché

Notes de comportement ou décisions déjà prises : aucune action.

- MS-1, MS-25.
- PA-1, PA-2, PA-3 (déjà marqués « résolu »).
- FA-1 à FA-4 (« Tranché le 2026-12-20 »).
- FE-1 à FE-4 (changements de comportement), FE-5 (heure très ancienne, d01065e + ac3bd24), FE-6 (noms des boutons validés).
- FP-1 à FP-6 (changements de comportement), FP-7 à FP-13 (« Tranché le 2026-12-14 », de79234).

Total : 2 + 3 + 4 + 6 + 13 = 28.

## Avant le festival

1. **Réinitialiser Crew et Fest sur la base de production** (AS-1) — S, aucun code.
   Tant que ce n'est pas fait, le planning et les entrées existants restent rattachés à `edition-2024`. Exemple : la base locale contient encore les postes et les bénévoles des démos.
   *Recommandation :* vérifier pendant la répétition (phase 2), sur une copie, que la réinitialisation depuis `/admin.html` repart bien de zéro ; puis la faire le jour du déploiement.

2. **Coupure pendant un rejeu : faux « Action impossible. »** (FE-14) — M.
   Si la connexion tombe pendant que la file hors ligne se vide, l'écran affiche « Action impossible. » alors que la commande reste en file et passe plus tard. Exemple : au retour du réseau, 3 inscriptions partent, le Wi-Fi recoupe, l'accueil voit un refus pour Léa, qui est pourtant inscrite une minute après. Touche aussi « Désinscrire » et « Corriger ».
   *Recommandation :* oui. L'appelant attend tant que la commande est en file ; seul un vrai refus du serveur le rejette (test avec une fausse connexion coupée au milieu du rejeu).

3. **« Désinscrire » ou « Corriger » hors ligne sans état « à envoyer »** (FP-14) — M.
   Hors ligne, la personne reste affichée comme si rien ne s'était passé ; un second appui plus tard donne « Cet élément n'existe plus. ». Exemple : sur le téléphone du programme, on désinscrit Noé sans réseau, Noé reste dans la liste, on réappuie, message d'erreur.
   *Recommandation :* oui. Montrer « à envoyer » sur la ligne (désinscription ou nouveau nom), comme pour les inscriptions.

4. **Files hors ligne d'un autre compte jamais nettoyées** (KR-4) — S/M.
   Sur un téléphone partagé, la file `ludinator:queue:<compte>` d'un compte déconnecté reste dans le navigateur. Elle peut contenir des noms de participant·es (souvent des enfants), qui survivent alors à « Effacer les noms ».
   *Recommandation :* oui. À la déconnexion : file vide → supprimée ; file non vide → confirmation « 2 actions pas encore envoyées seront perdues. ».

5. **Le contrôle d'homonyme de `CreateVolunteer` ne marche pas** (CA-1) — S.
   Il compare `v?.name?.value` alors que la projection donne `{ id, name }` : on peut créer deux « Léa » sans aucun avertissement. `LinkAccount` qui crée un bénévole ne vérifie rien non plus.
   *Recommandation :* oui. Corriger la comparaison (casse et accents ignorés, avec `normalizeName`) ; `LinkAccount` refuse aussi l'homonyme, et l'admin choisit alors le bénévole existant dans la liste.

6. **Pas de longueur maximale pour un nom de bénévole** (CA-2) — S.
   Un nom de 5 000 caractères (par exemple un `accountName` Keycloak) est accepté et casse la mise en page du planning.
   *Recommandation :* oui. Limiter `VolunteerName` à 100 caractères, comme le nom d'un·e participant·e Fest, et réduire les espaces multiples à un seul.

7. **Badge « Hors ligne » toutes les 5 minutes** (KR-5) — M, à confirmer.
   Le jeton expire toutes les 5 min ; le serveur coupe alors l'identité et le badge passe brièvement à « Hors ligne ». À l'accueil, ça peut faire croire que le réseau est tombé.
   *Recommandation :* l'observer pendant la répétition ; si c'est visible, rafraîchir le jeton 30 s avant son expiration.

À mesurer pendant la répétition, sans décision pour l'instant : FE-15 (projection en O(n²) sur les entrées). Chaque commande reconstruit la projection ; avec ~2 000 entrées, le temps est noté dans `2026-12-20-repetition.md`.

## Plus tard

Une ligne par groupe ; détail dans le doc d'origine.

- **Accessibilité du shell** : AS-3 (lien d'évitement), AS-4, AS-5 (repère Admin), AS-6, AS-7, AS-8, AS-9.
- **Badge et connexion** : AS-10, AS-11, AS-12, AS-13 ; KR-3, KR-6, KR-7, KR-8, KR-11, KR-12, KR-13, KR-14, KR-15.
- **Rigueur du design system** : AS-16, AS-17, AS-18, AS-19, AS-20, AS-21 ; DS-17 à DS-23 ; FA-10 (`.ds-clear-bottom-nav` mort depuis le retrait de Bootstrap).
- **Composants du design system** : DS-1 (modalité du tiroir, contourné par `drawer.body`), DS-2, DS-4 à DS-16.
- **Sécurité, déploiement (à documenter)** : CA-4, CA-5, CA-6, CA-7 ; KR-1 (CSP), KR-2 (reste : payloads admin).
- **Comptes et annuaire** : CA-8 à CA-14.
- **Mes créneaux** : MS-2 à MS-13 (écran), MS-14 à MS-19 (domaine et serveur), MS-20 à MS-24 (tests).
- **Planning admin** : PA-4 à PA-10 (données), PA-11 à PA-24 (écran et vérifications navigateur), PA-25 à PA-29 (tests).
- **Architecture et types** : KR-16, KR-17 ; FE-16 ; FP-21 à FP-25.
- **Textes et documentation** : KR-18 à KR-21 ; KR-23 (README « sans compte ni connexion »).
- **Fréquentation** : FA-5 à FA-9 (écran), FA-11, FA-12 (nettoyage), FA-13 à FA-16 (tests).
- **Compteur d'entrées** : FE-7 à FE-13 ; FE-15 (performance, mesurée en phase 2) ; FE-17.
- **Programme** : FP-15 à FP-20 (écran), FP-26 à FP-29 (tests).

## Décompte

| Doc | Points | Corrigé | En partie | Info | Avant | Plus tard |
|---|---|---|---|---|---|---|
| app-shell (AS) | 21 | 3 (2, 14, 15) | 2 (3, 5) | 0 | 1 (1) | 15 |
| crew-accounts (CA) | 14 | 1 (3) | 0 | 0 | 2 (1, 2) | 11 |
| crew-my-slots (MS) | 25 | 0 | 0 | 2 (1, 25) | 0 | 23 |
| crew-planning-admin (PA) | 29 | 0 | 0 | 3 (1–3) | 0 | 26 |
| design-system (DS) | 23 | 1 (3) | 0 | 0 | 0 | 22 |
| keycloak-roles (KR) | 23 | 3 (9, 10, 22) | 1 (2) | 0 | 2 (4, 5) | 17 |
| fest-attendance (FA) | 16 | 0 | 0 | 4 (1–4) | 0 | 12 |
| fest-entries (FE) | 17 | 0 | 0 | 6 (1–6) | 1 (14) | 10 |
| fest-programme (FP) | 29 | 0 | 0 | 13 (1–13) | 1 (14) | 15 |
| **Total** | **197** | **8** | **3** | **28** | **7** | **151** |

Les points « en partie corrigé » comptent dans leur colonne, pas dans « Plus tard » (leur reste y est seulement rappelé).
