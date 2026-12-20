# Fest — « Fréquentation » : points reportés

Plan : `docs/superpowers/plans/2026-12-13-fest-attendance.md` (branche `fest-attendance`). Chaque tâche a été relue, la démo a été validée le 2026-12-20, puis toute la branche a été relue sous 4 angles (conformité au plan, calcul et CSV, écran et design system, architecture et tests), avec un tri des points mineurs des relectures de tâche. Aucun point important ; 16 mineurs confirmés, 1 écarté. Aucun n'a été jugé utile à corriger avant la fusion.

## Tranché le 2026-12-20
- Jours du festival inconnus : aucun jour marqué « (hors festival) », dates triées.
- « (hors festival) » reste lu seulement par les lecteurs d'écran.
- Totaux au-dessus des barres, défilement horizontal sur téléphone, seules les entrées arrivées au serveur sont comptées : acceptés à la démo.
- AGENTS.md ne parle plus de Bootstrap en cours de retrait (3491d0a) ; l'événement `section-change`, plus écouté, est retiré (629271c).

## Comportement et accessibilité
- Les heures sont regroupées par heure locale : le jour d'un changement d'heure (mars, octobre), une heure est doublée ou absente. Sans effet pour un festival en juillet.
- Quand le dernier jour disparaît (réinitialisation de Fest) alors que le focus était dans le graphique ou le tableau, le focus retombe sur la page.
- `<ds-bar-chart>` sans `label` est un groupe focalisable sans nom ; sans `series`, la légende a une pastille sans nom, et les noms au-delà du deuxième sont ignorés. Fest fournit toujours les deux.
- Les zones défilantes du graphique et du tableau sont toujours des arrêts de tabulation, et le nom du jour est annoncé deux fois.
- Le tableau d'exemple du catalogue a une légende différente du texte fixé par le plan, et calcule l'heure de fin avec `parseInt + 1` (« 24 h » pour un exemple à 23 h).

## Nettoyage
- `.ds-clear-bottom-nav` et son `!important` n'existaient que pour le `.bottom-0` de Bootstrap ; la classe, ses gardes et la justification dans `docs/design-system.md` et `nav.css` sont désormais inutiles.
- Le formatage local AAAA-MM-JJ est écrit trois fois ; la valeur par défaut « aujourd'hui » d'`AttendanceView` n'est jamais utilisée.
- `AttendanceView` crée lui-même l'adaptateur de téléchargement au lieu de le recevoir du câblage.

## Tests
- La remise à `picked = false` lors d'un repli n'est pas testée.
- Le test qui garde le graphique et le tableau vérifie l'identité des nœuds, pas que le focus survit.
- La vérification `scrollLeft` du test de focus du graphique ne peut pas échouer sous jsdom.
- La garde « plus de chart.js » ne regarde que `package.json` et les imports entre guillemets.
