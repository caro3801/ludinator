# Fest — Fréquentation (plan 3 sur 3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remplacer l'ancien graphique de Fréquentation (Chart.js, Bootstrap) par une vue du design system : entrées **par heure**, jour par jour, en histogramme adultes / enfants empilés avec un tableau dessous, et un export CSV ; retirer enfin Chart.js et le dernier `<link>` Bootstrap de `fest.html`.

**Architecture:**
- Pas de nouvelle commande : la Fréquentation est une **lecture** des saisies projetées (`FestView.entries`, plan 2).
- Modèle de lecture pur `attendanceView` (regroupement par date et heure **locales** du clic) et `attendanceCsv` (texte CSV), testés sans DOM.
- Nouveau composant du design system `<ds-bar-chart>` (SVG, barres empilées, deux séries) avec deux jetons de couleur de série par thème, contrastes testés ; le **tableau** est la source accessible, le graphique est décoratif pour les lecteurs d'écran (résumé en `aria-label`).
- Téléchargement derrière un port (`FileDownloader`) pour garder la vue testable.

**Tech Stack:** TypeScript, Web Components (light DOM), SVG, Vitest + jsdom (`npm test`), design system maison.

**Spec:** `docs/superpowers/specs/2026-12-12-fest-design.md` (§5.5, §5.8 point 3, §6, §7 « composant d'histogramme », §8).

**Point de départ :** `main` **après la fusion des plans 1 et 2 Fest**. Réutilise : `<fest-screen>` et son volet `attendancePane`, `FestView.entries` (`{ id, adults, children, recordedAt }`), `readEditionDays`, `src/shared/edition/editionDays.ts` (`festivalDays`, `frenchDateLabel`, `dayNameOf`), `src/shared/ui/dom.ts`, `wireLegacyAttendance` (à supprimer ici), `CURRENT_EDITION`. **Avant d'exécuter, relire ce plan contre le code fusionné** et noter tout écart de nom dans le ledger.

## Global Constraints

- TDD strict, un commit par tâche ; `npm test` (jamais `npx vitest` nu), `npm run test:server`, `npm run type-check`, `npm run build` verts avant chaque commit.
- Hexagonal : `src/fest/**` n'importe jamais `src/crew/**`.
- **Jamais hors du design system** : à la fin de ce plan, `fest.html` n'a plus aucun Bootstrap et le dépôt plus aucune dépendance `chart.js`.
- Couleurs de série en jetons sémantiques, deux thèmes ; contraste **≥ 3:1** de chaque série contre `color-surface`, et l'information n'est **jamais portée par la couleur seule** (légende textuelle + tableau).
- Regroupement par **date et heure locales** du clic : une entrée à 14:32 compte dans « 14 h–15 h » de sa date ; les entrées après minuit ou hors des jours du festival restent visibles sous leur propre date et figurent dans le CSV (rien ne disparaît).
- CSV : séparateur `;`, en-tête `date;heure;adultes;enfants;total`, dates `AAAA-MM-JJ`, heures `HH:00`, encodage UTF-8 avec BOM, pour chaque date, une ligne par heure de la première à la dernière heure avec des entrées, **heures creuses incluses à 0** (mêmes lignes que le tableau), triées ; nom de fichier `frequentation-edition-2026.csv` (`frequentation-${CURRENT_EDITION.id}.csv`).
- Visible par le staff et l'admin. Textes français exacts tels que fixés ici. WCAG 2.2 AA, deux thèmes, axe sans violation.

## Review Focus

1. **Entrée à 00:30 après une soirée.** Elle apparaît sous la date du lendemain, heure « 00 h–01 h », et dans le CSV. Test : Task 2.
2. **Entrée d'un jour hors festival (répétition non réinitialisée, téléphone déréglé).** Le jour apparaît en dernière puce, après les jours du festival. Test : Task 2.
3. **Heure creuse au milieu de la journée.** L'histogramme, le tableau et le CSV montrent cette heure à 0, pour ne pas fausser la lecture. Test : Task 2.
4. **Aucune entrée.** La vue affiche « Aucune entrée pour l'instant. » et le bouton CSV est indisponible. Test : Task 3.
5. **Nouvelle saisie pendant que la vue est ouverte.** Le graphique et le tableau se mettent à jour sans perdre le jour choisi ni le focus. Test : Task 3.

---

### Task 1: Design system — histogramme empilé

**Files:**
- Modify: `src/design-system/tokens/tokens.ts` (+ test), `src/design-system/tokens/tokens.generated.css` (`npm run tokens`)
- Create: `src/design-system/components/DsBarChart.ts` (+ test), `src/design-system/components/bar-chart.css`
- Modify: `src/design-system/catalogue/catalogue.ts` (+ test), `docs/design-system.md`

**Interfaces:**
- Jetons `color-series-1` et `color-series-2` dans les deux thèmes ; paires déclarées `color-series-1/color-surface` et `color-series-2/color-surface` en `ui` (≥ 3:1), et les deux séries distinctes l'une de l'autre (≥ 1,5:1 entre elles, vérifié par un test dédié).
- `<ds-bar-chart>` : propriété `data: { label: string; values: [number, number] }[]`, attributs `series` (« Adultes|Enfants ») et `label` (titre accessible) ; rend un `<figure>` avec une légende textuelle (pastille + nom de série) et un `<svg role="img" aria-label="…">` dont le résumé est « {label} : pic de {N} entrées à {libellé} » ; barres empilées, hauteur proportionnelle au maximum ; libellés d'axe en texte SVG ; aucun attribut `style` (positions en attributs SVG, couleurs par classes et jetons).
- `prefers-reduced-motion` : aucune animation (le composant n'en a pas).

- [ ] **Step 1: Tests** — contraste des nouvelles paires dans les deux thèmes ; `data` de 3 barres → 3 groupes de 2 `rect`, la barre la plus haute a la hauteur maximale ; `aria-label` exact pour `[{label:'14 h', values:[10, 5]}, {label:'15 h', values:[2,1]}]` et `label="Samedi"` → « Samedi : pic de 15 entrées à 14 h » ; `data` vide → pas de barre, `aria-label` « Samedi : aucune entrée » ; légende textuelle présente ; catalogue : section « Histogramme », axe sans violation.
- [ ] **Step 2:** `npm test -- src/design-system` → FAIL. **Step 3:** Implémenter. **Step 4:** PASS.
- [ ] **Step 5:** `git commit -m "feat(design-system): stacked bar chart with series tokens"`

### Task 2: Modèle de lecture et CSV de la Fréquentation

**Files:**
- Create sous `src/fest/application/attendance/` : `attendanceView.ts`, `attendanceCsv.ts`, `fixtureAttendance.ts` et leurs tests

**Interfaces:**
- `attendanceView(entries: readonly EntryView[], editionDays: readonly string[]): AttendanceDay[]` ; `AttendanceDay { date: string; label: string; festival: boolean; hours: AttendanceHour[]; total: number }` ; `AttendanceHour { hour: number; label: string; adults: number; children: number; total: number }` :
  - date et heure **locales** de `recordedAt` ; `label` du jour = `frenchDateLabel(date, { year: false })` avec majuscule (« Samedi 4 juillet ») ;
  - ordre : jours du festival (dans l'ordre des dates) qui ont des entrées, puis les autres dates triées ; `festival: false` pour celles hors festival ;
  - `hours` : de la première à la dernière heure avec des entrées, **heures creuses incluses à 0** ; `label` « 14 h–15 h » ;
- `defaultDay(days: AttendanceDay[], today: string): string | null` : la date du jour si elle a des entrées, sinon la dernière date du festival qui en a, sinon la première, sinon `null`.
- `attendanceCsv(days: AttendanceDay[]): string` : BOM + en-tête + lignes `2026-07-04;14:00;10;5;15`, une par `AttendanceHour` (heures creuses à 0 incluses), fin de ligne `\r\n`.

- [ ] **Step 1: Tests** (fixture : jours 2026-07-04 et 2026-07-05 ; entrées samedi 14:05 (2 ad.), 14:32 (2 ad. 1 enf.), 16:10 (1 enf.), dimanche 00:30 (1 ad.), et une le 2026-07-02 à 10:00) :
  - samedi : heures 14, 15 (0), 16 ; 14 h → 4 adultes 1 enfant 5 total ; `total` du jour = 6 ;
  - dimanche contient l'entrée de 00:30 dans « 00 h–01 h » ;
  - le 2 juillet vient en dernier, `festival: false` ;
  - `defaultDay(days, '2026-07-05')` → `'2026-07-05'` ; `defaultDay(days, '2026-08-01')` → `'2026-07-05'` ;
  - CSV exact (BOM, en-tête, 5 lignes, dont `2026-07-04;15:00;0;0;0`) ;
  - aucune entrée → `[]` et CSV = BOM + en-tête seul.
- [ ] **Step 2:** `npm test -- src/fest/application/attendance` → FAIL. **Step 3:** Implémenter (pur). **Step 4:** PASS.
- [ ] **Step 5:** `git commit -m "feat(fest): attendance per hour read model and CSV"`

### Task 3: Vue « Fréquentation »

**Files:**
- Create: `src/fest/adapters/ui/attendance/AttendanceView.ts` (+ test), `src/fest/ports/FileDownloader.ts`, `src/fest/adapters/download/BrowserFileDownloader.ts` (+ test)
- Modify: `src/fest/adapters/ui/FestScreen.ts` (+ test), `src/fest/wireFest.ts` (+ test)

**Interfaces:**
- `interface FileDownloader { download(fileName: string, content: string, mimeType: string): void }` ; adaptateur navigateur : `Blob` + lien `download` temporaire, retiré après le clic.
- `<attendance-view>` : propriétés `view: FestView`, `editionDays`, `downloader: FileDownloader`, `today: () => string` (date locale `AAAA-MM-JJ`).
  - `h2` « Fréquentation par heure » ; puces des jours (une par `AttendanceDay`, libellé court « Sam 4 », jour hors festival suffixé « (hors festival) » dans son nom accessible) ; jour initial `defaultDay`, conservé quand de nouvelles saisies arrivent ;
  - `<ds-bar-chart series="Adultes|Enfants" label="{label du jour}">` ;
  - tableau `<table>` avec `<caption>` « Entrées par heure, {label du jour} », colonnes « Heure », « Adultes », « Enfants », « Total », ligne de total « Total » ;
  - bouton secondaire « Télécharger (CSV) » → `downloader.download('frequentation-edition-2026.csv', attendanceCsv(tous les jours), 'text/csv;charset=utf-8')` ; aucune entrée → bouton `aria-disabled` et « Aucune entrée pour l'instant. ».
- Le volet `attendancePane` de `<fest-screen>` contient `<attendance-view>` ; `wireFest` lui passe `view` et `editionDays`.

- [ ] **Step 1: Tests** (fixture de la Task 2) : jour initial = date du jour injectée ; choisir « Sam 4 » montre 3 lignes d'heures + total, valeurs exactes ; nouvel état avec une entrée de plus → la ligne change, le jour choisi et le focus restent ; « Télécharger (CSV) » appelle le port avec le nom et le contenu exacts ; aucune entrée → message exact et bouton indisponible ; axe sans violation ; aucun attribut `style`.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter. **Step 4:** PASS.
- [ ] **Step 5:** `git commit -m "feat(fest): attendance view with per-hour chart, table and CSV export"`

### Task 4: Retirer l'ancien graphique, Chart.js et Bootstrap

**Files:**
- Delete: `src/fest/adapters/ui/FestAttendanceChart.ts` (+ test), `src/fest/adapters/ui/bucketBatches.ts` (+ test), `src/fest/wireLegacyAttendance.ts` (ou son nom fusionné, + test)
- Modify: `fest.html`, `src/fest/wireFest.ts` (+ test), `src/fest/adapters/ui/FestScreen.ts`, `src/shell/pages.test.ts`, `package.json` / `package-lock.json` (`npm uninstall chart.js`), `src/shared/escapeHtml.ts` (supprimer s'il n'a plus d'utilisateur)

**Interfaces:**
- `fest.html` : plus aucun `<link>` Bootstrap.
- `pages.test.ts` : **aucune** page HTML ne référence `bootstrap` ; le dépôt ne dépend plus de `chart.js` (`package.json`).

- [ ] **Step 1: Tests** — `pages.test.ts` : `fest.html`, `index.html`, `admin.html` sans « bootstrap » ; `package.json` sans `chart.js` ; `grep -rn "chart.js\|bootstrap" src` ne renvoie rien (hors tests de garde).
- [ ] **Step 2:** FAIL. **Step 3:** Supprimer, désinstaller. **Step 4:** PASS, `npm run build` vert (taille du bundle Fest en baisse, à noter dans le rapport).
- [ ] **Step 5:** `git commit -m "refactor(fest): remove the legacy chart, Chart.js and Bootstrap"`

### Task 5: CHECKPOINT — démo et relecture de branche

- [ ] **Step 1:** `make dev` (avec Keycloak) sur une **copie** de la base contenant des saisies sur deux jours (en saisir depuis « Entrées », dont une après minuit si possible en changeant l'heure du clic dans un test manuel). Scénario :
  1. « Fréquentation » : jour courant présélectionné, histogramme et tableau cohérents ; passer d'un jour à l'autre.
  2. Saisir une entrée dans un autre onglet : la vue se met à jour sans changer de jour.
  3. Télécharger le CSV et l'ouvrir dans un tableur : accents, séparateur, colonnes.
  4. Thème fort contraste : séries lisibles, légende et tableau présents.
  5. Vérifier qu'aucune requête vers le CDN Bootstrap ne part (onglet réseau).
- [ ] **Step 2:** S'arrêter, montrer la démo à l'utilisatrice et attendre sa validation. Ensuite : relecture finale de branche sous plusieurs angles, une seule vague de corrections, puis la note des points différés. **Fin de la phase Fest.**
