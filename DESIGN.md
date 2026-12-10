# Direction design — « Cadran » (v28)

Remplace « Chronographe affiné » (v15). Refonte de la peau et du mouvement uniquement :
`logic.js`, `store.js`, le schéma IndexedDB, la stratégie du service worker et tous les
hooks (`data-action`, `data-nav`, ids) sont inchangés. Seul ajout : `data-action="theme"`.

## Parti pris

Un **instrument de mesure**, pas une app fitness. Trois décisions tiennent tout le reste :

1. **Monochrome os & graphite.** L'action primaire n'est pas une couleur : c'est l'inversion
   (encre sur papier, os sur cadran). Contraste maximal, lisible en sueur, et aucune couleur
   ne se dévalue à force d'être partout.
2. **Une seule couleur vive : le vermillon de l'aiguille** (`--signal`). Elle ne marque que ce
   qui est *vivant ou en cours* : trotteuse, arc du chrono, série validée, onglet actif,
   semaine en cours, zone de volume réaliste. Jamais un fond de bouton texte (le blanc sur
   vermillon ne passe pas AA ; le ✓ validé utilise une encre sombre dessus).
3. **Volt = PR, rien d'autre.** Ambre = avertissement (deload, fatigue, coude).

Motifs récurrents : graduations (60 traits, 12 majeurs — `dialTicks()`), filets fins plutôt
qu'ombres, capitales condensées pour les titres (`font-stretch`, police système : rendu
condensé là où la police système expose un axe de largeur, normal ailleurs), chiffres en
mono tabulaire, étiquettes en mono capitales espacées (gravure de lunette).

## Tokens (`css/app.css`, `:root`)

- Surfaces : `--paper --card --sunk --line --line-2` · encres : `--ink --ink-2 --muted`.
- Cadran (toujours sombre : hero, programme actif) : `--face --face-ink --face-muted --face-line`.
- `--signal / --signal-ink / --on-signal`, `--volt`, `--amber`, `--danger`.
- Alias hérités gardés pour `ui.js` : `--steel`, `--accent-steel`, `--good`.
- Rayons 18 / 12 / 8. Mouvement : `--dur-1..4` (120 / 200 / 320 / 520 ms),
  `--ease-out`, `--ease-in`, `--ease-in-out`, `--ease-spring` (`linear()` si supporté, sinon bézier).
- Thème : auto (système) ou forcé via Réglages → `localStorage['chrono-theme']` →
  `html[data-theme]`, appliqué par `window.applyTheme()` (script inline d'`index.html`,
  avant le CSS). Les tokens sombres existent en deux exemplaires (media query + attribut) :
  toute modification doit être faite aux deux endroits.

## Système de mouvement

| Moment | Mécanisme |
|---|---|
| Navigation | `go()` → `render(true)` pose `.view.enter` + `data-dir` (−1/0/1 selon l'ordre des onglets). Cascade 30 ms sur les enfants. Un `render()` simple ne rejoue **rien**. |
| Tab bar | Construite une fois ; seul `aria-current` et `--tab-i` changent → l'index vermillon glisse au ressort. |
| Segments | `.seg2[data-seg][data-i]` + `syncSegs()` : l'indicateur repart de sa position précédente. |
| Série validée | `stampSet()` (WAAPI) : tampon du ✓, champs qui se verrouillent, pip et compteur de la carte. |
| Chrono | S'ouvre en cercle depuis le ✓ (`clip-path`, `--ox/--oy`). Piloté par une **échéance** (`endAt`), aiguille en rAF (transform seul), texte réécrit 1×/s. Pulsation ≤ 10 s. Fin = flash puis retour. |
| Sheets | Entrée au ressort, sortie animée (l'id `sheet` est libéré tout de suite), remplacement en fondu, glisser-pour-fermer qui part de la position du doigt. |
| Récap / PR | `countUp()` sur `[data-count]` ; bannière volt : apparition au ressort, éclat qui balaie, lignes révélées une à une. |
| Onboarding | La carte n'entre, dans le sens de la marche, que si l'étape change. |
| Mouvement réduit | Tout est coupé (durées ≈ 0, aiguilles figées, sorties immédiates) sauf un fondu de 120 ms sur chrono et sheets. |

Écart assumé par rapport à l'audit : **pas de View Transitions API**. Elle rend la mise à
jour du DOM asynchrone alors que tout `ui.js` suppose un rendu synchrone, gèle les taps
pendant la transition et capture toute la page. L'entrée CSS directionnelle donne l'essentiel
de l'effet sans ces risques.

## Ajouts v17 (hors pure peau)

- **Jauge de séance** collante : temps écoulé (bat chaque seconde) + séries faites / total (`syncGauge()`).
- **Bip de fin de repos** (WebAudio, `armSound()` dans le tap sur ✓, `beep()` à la fin ; réglage
  `localStorage['chrono-sound']`, `data-action="sound"`). Non vérifié sur iPhone réel.
- **Écran allumé pendant toute la séance** (Wake Lock repris au retour au premier plan), plus
  seulement pendant le repos.
- Pas de chrono de repos après la toute dernière série de la séance.
- Textes périmés corrigés (renvois vers « Réglages » pour changer de programme).

## Changements de comportement v18

- **La séance est enregistrée dès « Enregistrer la séance » (récap).** Le check-in vient après et
  ne fait que compléter la séance déjà sauvée ; le fermer ne perd plus rien.
- **Charge vide** sur un exercice chargé : reprend celle de la dernière fois, sinon refuse la
  validation (pas de série à 0 kg). Poids du corps : inchangé.
- **Échauffement** : validé sans chrono de repos.
- **RIR** : plus de 2 pré-rempli ; un champ vide est enregistré vide.
- **Changer la séance du jour** : un seul chemin (liste → aperçu → « Mettre cette séance à
  aujourd’hui »). L'action `bump` reste gérée mais n'est plus émise.
- **Tendance du poids** lue selon l'objectif de l'onboarding (`weightTrend()`), neutre sans objectif.
- **Record en direct** : bandeau volt dans le chrono (ou toast volt) à l'instant de la série,
  une fois par palier (`block.prSeen` dans le brouillon), jamais sans historique sur l'exercice.

Tests : `tools/e2e-behaviour.js` (16 contrôles).

## v19 — Profil & IMC

- `settings.profile` étendu : `heightCm`, `targetWeightKg`, `birthYear`, `sex` (tous facultatifs,
  bornes plausibles, hors bornes = ignoré). Poids courant = dernière pesée du store `body`.
  Feuille « Mon profil » (`profile-open`, `profile-goal`, `profile`) depuis Réglages et Progrès :
  **l'objectif est enfin modifiable** après l'onboarding. Taille demandée à l'onboarding.
- Logique pure (`logic.js`) : `bmi`, `waistToHeight` (NICE NG246), `weightSlope` (régression
  sur 28 j, ≥ 3 pesées sur ≥ 7 j), `targetProjection` (statuts none / noweight / reached /
  insufficient / flat / wrongway / ontrack ; alerte si perte > 1 %/sem).
- Composant **règle graduée** (`scaleSVG`) : bandes de classes, index vermillon qui glisse à
  l'entrée de vue. IMC toujours accompagné de l'avertissement muscle/gras.
- Tests : `tools/e2e-profile.js` (26 contrôles, clair + sombre).

## v20 — Bibliothèque d'illustrations Everkinetic

- 269 mouvements importés (`illu/ek/<id>-a.svg` relaxation, `-b.svg` tension ; 6 Mo, chargés à la
  demande et mis en cache par le service worker ; ceux du catalogue sont préchargés 2,5 s après
  le démarrage par `ILLU.warm`). Index : `js/illu-index.js` (généré).
- Trait seul utilisé en **masque CSS** coloré par `--ink` → suit clair/sombre. Animation =
  fondu croisé des deux poses (opacity seule, 3 s), jouée seulement à l'écran
  (IntersectionObserver), figée sur la pose de contraction en mouvement réduit.
- `ILLU.forEx(ex)` remplace `svgFor(pattern, muscle)` partout. Priorité : `ex.illu` choisi
  (id EK ou `'none'`) → correspondance revue (`MAP`, 40 exos du catalogue, confiance high/med)
  → schéma maison. 11 exos sans équivalent honnête gardent le schéma.
- Tap sur l'illustration en séance → vue agrandie (consignes, avertissement coude, mention
  « variante proche » si confiance med, crédit). Formulaire d'exercice : choix d'illustration
  parmi toute la bibliothèque (titres anglais). Crédits dans Réglages ; `illu/LICENSE`.
- Piège rencontré : arrondir les coordonnées casse les dessins (tracés relatifs → erreur
  cumulée). Le script n'arrondit plus.
- Tests : `tools/e2e-illu.js` (30 contrôles, clair / sombre / mouvement réduit).

## v21 — Objectifs

- **Données** : clé `meta.goals` (liste), chargée par `Store.load()`, sauvée par `Store.saveGoals()`, incluse dans l'export/import. Pas de changement de schéma IndexedDB.
- **Logique pure** : `js/goals.js` (`window.Goals`). Cinq types : `lift` (1RM estimé ou charge sur un exercice), `weight`, `waist` (résultat) ; `freq`, `volume` (action). Progression des résultats = (actuel − départ) / (cible − départ) ; des actions = semaines validées / semaines visées, **comptées depuis la création, sans exiger de consécutivité** (une pause ne remet rien à zéro). Poids/taille : tolérance ±0,5.
- **Suggestions** : perf = +5 % arrondi à 2,5 kg ; régularité = moyenne des 4 dernières semaines, plafonnée au programme ; volume = 12 séries/sem ; poids = cible du profil sinon ±2–4 kg selon l'objectif.
- **Duo résultat + action** : après un objectif de résultat, si aucun objectif d'action n'est en cours, une feuille propose « N séances/sem pendant 8 sem ».
- **Cadran** : 60 graduations + arc vermillon + % au centre. L'aiguille n'apparaît **qu'à la célébration**, où elle boucle le tour pendant que la carte s'inverse (encre ↔ papier). **Pas de volt** : il reste réservé aux records.
- **Échéance passée** : statut `overdue`, arc gris, texte neutre ; prolonger (+4 sem), ajuster, archiver ou supprimer (double tap).
- **Synchro** : le poids cible d'un objectif `weight` et celui du profil restent identiques dans les deux sens.
- Accueil : 2 objectifs actifs max (en retard d'abord, puis les plus avancés). Progrès : liste complète + « Atteints ».
- Tests : `tools/e2e-goals.js` (61 vérifications, clair/sombre + mouvement réduit).

## v22 — Énergie (calories)

- **Logique pure** : `js/nutrition.js` (`window.Energy`). Repos = Mifflin-St Jeor (Katch-McArdle affiché en comparaison si % de gras renseigné). Dépense = repos × facteur d'activité **ou** repos × 1,1 + énergie active importée (moy. ≥ 3 jours) : une seule source, jamais les deux (double comptage). Arrondi à 50 kcal, fourchette ±10 % tant que la boucle adaptative n'a pas de données.
- **Cibles** : sèche = −0,5 à −1 %/sem (déficit plafonné à 25 %) ; masse = +5 à +10 % (heuristique déclarée) ; recomposition = maintenance à −10 % (heuristique) ; protéines 1,6 (1,8 en sèche) à 2,2 g/kg.
- **Boucle adaptative** : ≥ 14 jours d'apports saisis sur 28 j + pente de poids → maintenance observée = apports moyens − pente × 7 700 / 7. Devient la base de la cible ; l'écart avec la formule est expliqué (≥ 150 kcal) ou déclaré concordant.
- **Journal** : `meta.energy.days['AAAA-MM-JJ'] = { kcalIn, protein, activeKcal, steps, src }`. Saisie minimale (total kcal + protéines, ajouter ou remplacer, aujourd'hui/hier/avant-hier). Pas de base d'aliments.
- **Entrée unique** `Energy.ingest()` : saisie, lien `#sync?kcal=&steps=&kg=&date=` (confirmation obligatoire, URL nettoyée aussitôt), presse-papiers / champ texte (`chrono-sync?…`). Une pesée importée remplace celle du même jour et de la même source.
- **Limite iOS (importante)** : une PWA sur l'écran d'accueil n'a pas le stockage de Safari ; un lien ouvert par un Raccourci arriverait dans Safari. D'où la voie presse-papiers pour iPhone. Non vérifié sur un vrai iPhone.
- Séances : `durationMin` est désormais enregistré ; dépense brute (5 MET) affichée pour info, jamais ajoutée.
- UI : section « Énergie » dans Progrès, carte compacte sur l'accueil (seulement si la cible est calculable), feuilles Saisie / Activité & calcul / Import Santé ; la carte « Repas · bientôt » de Réglages devient « Santé & énergie ».
- Tests : `tools/e2e-energy.js` (68 vérifications, valeurs attendues calculées à la main).

## v24 — Le « pourquoi » (science des exercices, séances, programmes)

- **`js/science.js`** (`window.SCIENCE`), statique, lu à l'affichage, jamais stocké : il se met à jour avec l'app sans migration ni risque pour les données.
  - `EX` : fiche par exercice de base — muscles (portions), mécanisme, position où la tension culmine (étirée/milieu/contractée), niveau de preuve (solide / modéré / faible) avec sources. Les exercices perso gardent leur note libre.
  - `TPL` : logique rédigée de chaque séance intégrée ; masquée si l'utilisateur a modifié la séance (comparaison avec la liste d'origine).
  - `steps()` : raison de chaque étape **déduite de règles** (rôle, muscle principal/secondaire, portions fines du deltoïde, antagonistes sans muscle partagé, longueur) + précisions par exercice. Fonctionne pour les séances perso.
  - `PROG` : pourquoi / pour qui / limites / sources par programme. `PRINCIPLES` : feuille « Comprendre » (8 principes sourcés).
- **Corrections** : « 2×/semaine, l'optimum prouvé » retiré (à volume égal la fréquence change peu, Schoenfeld 2019, Pelland 2024). Ordre corrigé dans 5 séances (Legs B : split bulgare avant le leg curl ; Push A et PPL3 : triceps au-dessus de la tête en premier ; PPL5 : dips avant la corde ; Upper A : rowings avant les latérales). Règle vérifiée par test : jamais un polyarticulaire après une isolation.
- **Nouveaux programmes** : Upper/Lower étiré 4 j, Full Body supersets 3 j, Minimaliste 2 j (exercices existants uniquement : les exercices de base ne sont seedés qu'au premier lancement).
- **Migration programmes v3** : ajoute les nouveaux programmes et ne remplace une séance que si sa liste d'exercices est encore celle d'origine (séances modifiées préservées).
- UI : fiche exercice enrichie (aussi depuis la bibliothèque, tap sur le nom), « Pourquoi cet ordre ? » détaillé étape par étape (séance et aperçu), feuille programme (pour qui, limites, sources), feuille « Comprendre ».
- Tests : `tools/e2e-science.js` (27 vérifications, dont la migration).

## v25 — Onglet Nutrition (journal, macros, dépense, déficit)

- **6ᵉ onglet « Nutrition »** (route `food`, entre Progrès et Réglages), séparé de la partie sport. Tabbar : index
  glissant recalculé sur 6, libellés 8,5 px sans débordement (testé à 390 px).
- **Base d'aliments** : CIQUAL 2025 (ANSES, Licence Ouverte Etalab 2.0), 3 175 aliments génériques, `data/ciqual.json`
  (~300 Ko, ~90 Ko compressé) produit par `tools/import_ciqual.py`, chargé à la demande, en cache SW. Recherche sans
  accents, classement : début de nom, début de mot, aliments de base remontés, plats préparés descendus, favoris et
  récents en tête. 3 valeurs « type d'étiquette » (whey, skyr, barre) marquées comme telles. Portions usuelles
  (1 œuf = 55 g, 1 assiette = 200 g…) = ordres de grandeur.
- **Journal** (`js/food.js`, meta `food`) : 4 repas, ajout par recherche → feuille quantité (pas ±10 g, portions,
  aperçu kcal/macros en direct, part de la journée), ajout rapide (kcal seules), aliment perso (contrôle P+G+L ≤ 100 g),
  favoris, récents, « comme hier ». Les totaux alimentent `energy.days[k].kcalIn/protein` (`src: 'journal'`) : la cible
  adaptative v22 reste la seule vérité. Une saisie de total dans Progrès sur un jour journalisé devient une entrée rapide.
- **Code-barres** : numéro EAN → Open Food Facts (seul le numéro part ; ODbL), valeurs à vérifier avant
  enregistrement, produit mis en cache local. Caméra via `BarcodeDetector` seulement si disponible (pas Safari iOS).
- **Macros** (`Food.plan`) : protéines de la cible v22 (ou 2,7 g/kg de masse maigre en sèche si % gras connu),
  lipides 25 % (sèche) / 30 % de l'énergie, plancher 0,6 g/kg, glucides = reste ; avertissement sous 100 g de glucides
  ou 20 % de lipides. Réglables (curseurs) avec retour à l'automatique.
- **Dépense du jour** (`Energy.dayBurn`) : nouveau mode par défaut `detail` = repos (Mifflin) + digestion (10 % de
  l'apport) + pas (pas × 0,415 × taille ; 0,55 kcal/kg/km net) + séances ((MET − 1) × kg × h, MET 3,5 / 5 / 6 du
  Compendium 2024, cardio à 6 MET). Les modes facteur et Santé restent disponibles. Pas manquants → moyenne 7 j ou
  avertissement « dépense sous-estimée ».
- **Déficit** : bilan du jour (apport − dépense, ≈ g de tissu à court terme), semaine en barres divergentes, plan avec
  rythme de sèche 0,25–1 %/sem (déficit plafonné à 25 %, cible jamais sous le repos), projection **dynamique**
  (maintenance −22 kcal/j par kg perdu, Hall) comparée à la règle naïve 7 700 kcal/kg.
- **Mouvement** : anneau calorique (stroke-dashoffset, 900 ms) et barres de macros qui repartent de leur valeur
  précédente (`syncFx`), compteurs animés, entrée ajoutée surlignée, résultats de recherche en cascade, pile de dépense
  qui pousse, étoile favori à ressort, ligne de scan. Tout coupé en mouvement réduit.
- **Couleurs** : macros P = vermillon, G = bleu acier `--mac-c`, L = ocre `--mac-f` (tokens clair/sombre). Pas de
  rouge « dépassé » : au-delà de la cible, l'anneau passe à l'encre et un 2ᵉ tour fin le montre.
- Tests : `tools/e2e-food.js` (112 vérifications, clair + sombre/mouvement réduit, OFF simulé).

## v26 — Nutrition, suite du prompt (NEXT-PROMPT-NUTRITION §3–4)

- **Poids tendance (B1)** : `Energy.trend()` = moyenne exponentielle quotidienne α 0,1, jours sans pesée imputés ;
  carte avec pesées en points et tendance en trait (tracé animé). La maintenance observée garde la régression 28 j.
- **Bilan hebdomadaire (B2)** : `Energy.checkin()` dû tous les 7 jours si ≥ 5 jours notés (ou cible déjà validée) ;
  propose la cible recalculée bornée à ±150 kcal ; l'utilisateur applique ou garde. La cible validée est verrouillée
  (`settings.energy.locked`) ; changer d'objectif ou de rythme la libère. Pas d'ajustement automatique.
- **Pause de régime (B4)** : 2 semaines à la maintenance (`breakUntil`), chip « pause de régime », pas de bilan
  pendant la pause, reprise en un geste. Présentée comme outil d'adhérence (MATADOR : n = 51 hommes obèses).
- **Modes de suivi (A5) + garde-fous (§4)** : complet / protéines d'abord (anneau en g de protéines, kcal masquées
  mais toujours calculées) / pause (rien à remplir, historique gardé). Question de motivation facultative au premier
  passage ; « silhouette / poids » → proposition (pas obligation) du mode protéines.
- **Recettes (A4)** : « Enregistrer en recette » sur un repas ≥ 2 aliments → aliment perso, valeurs /100 g rapportées
  au poids final cuit.
- **Saisie express (C2)** : « 200 g riz, 2 œufs, 1,5 banane » → analyse locale (nombre, unité, recherche CIQUAL ;
  sans unité = portions usuelles), aperçu ligne par ligne, « Tout ajouter ».
- Tests : `tools/e2e-food.js` 151 vérifications.

## v27 — Bilan hebdomadaire : garde-fous de données

- Décision : la cible reste **validée à la main** (pas d'ajustement automatique) — un journal irrégulier ferait osciller
  un ajustement automatique, et l'utilisateur garde le contrôle.
- **Jours complets seulement** : la maintenance observée et le compteur du bilan ignorent les jours du journal avec un
  seul repas noté (probablement incomplets → apports sous-estimés → maintenance sous-estimée). Totaux saisis/importés
  pris tels quels.
- **Week-ends manquants** (`Energy.weekendGap`, 14 j : semaine notée ≥ 60 %, week-ends < 50 %) : avertissement dans le
  bilan et **aucune baisse proposée** tant que les week-ends manquent (une hausse reste possible).
- **Rappel** : quand un bilan est dû, la carte nutrition de l'accueil affiche « Bilan de la semaine ».
- Tests : e2e-food 159 vérifications.

## État et reste à faire (passation)

Fait : tokens, thème clair/sombre + bascule, séance, chrono, home, tab bar, sheets,
programme, volume, progrès, réglages, onboarding, récap/PR, icônes, ~180 styles inline migrés
en classes utilitaires. Vérifié par `tools/e2e.js` (57 contrôles × clair / sombre / mouvement
réduit, 0 erreur console).

Reste :
- **Vérification sur iPhone réel** (non faite) : rendu condensé des titres, 60 fps du chrono,
  ouverture `clip-path`, zones sûres.
- 27 `style="…"` restants dans `ui.js` (valeurs dynamiques ou mises en page ponctuelles).
- Éditeur « Mes séances » (`viewProgram`) et feuilles secondaires : héritent du système mais
  n'ont pas eu de passe dédiée.
- Illustrations d'exercices : recolorées, pas redessinées.
- Le bouton « Terminer la séance » est collant en bas de l'écran séance : à valider à l'usage.
- Dette inchangée : `ui.js` monolithe, `PROGRAMS_VERSION`, backlog fonctionnel (AUDIT §8).

Release : bumper `CACHE` (`sw.js`) **et** `APP_VERSION` (`js/app.js`) ; tout nouveau fichier
va dans `ASSETS`.

## v28 — Revue des preuves récentes (2023–2026)

Relecture des affirmations de l'app face à la littérature récente. Ce qui a changé, et pourquoi :

- **Deload** (contradiction réelle). Avant : bannière toutes les 5 semaines, « protège ta progression ».
  Coleman 2024 (PeerJ, 39 pratiquants) : une semaine d'arrêt n'apporte pas plus de muscle, un peu moins de force
  aux jambes ; Bell 2023 (Delphi) : pratique fondée sur le consensus d'entraîneurs. Limite déclarée : Coleman teste
  un arrêt complet, pas un −40 % de séries ; on n'a donc pas de preuve de nuisance du deload de l'app, seulement
  l'absence de preuve de bénéfice. `Logic.deloadStatus()` ne se déclenche plus au calendrier : ≥ 4 semaines depuis
  le dernier ET (≥ 2 exercices en stagnation « série » sur 6 semaines OU ≥ 2 check-ins fatigués sur 14 jours).
- **Stagnation** : si la dernière séance est déjà à ≤ 1 RIR en moyenne, on saute le levier « rapproche-toi de
  l'échec » (Refalo 2024 : 1–2 RIR ≈ échec pour la croissance) et on propose une série.
- **Principes** : Pelland publié (Sports Med 2026) ; plateau par séance ~11 séries fractionnelles (Remmert 2025,
  prépublication) ; « près de l'échec, pas forcément à l'échec » ; position étirée confirmée par une méta-analyse
  2025 (effet modeste) ; nouveau principe « deload sur signal ». 9 principes.
- **Nutrition** : protéines par repas = repère, pas plafond (Trommelen 2023, 100 g > 25 g sur 12 h) ; déficit
  > ~500 kcal/j signalé dans la règle et le sélecteur de rythme (Murphy & Koehler 2022, seuil contesté) ;
  pause de régime présentée comme outil d'adhérence (Peos 2021 ICECAP : pas d'avantage gras/masse maigre,
  moins de faim).
- **Non changé, vérifié** : 1,6 g/kg comme plateau moyen de protéines (pas de méta-analyse 2024–2025 contraire
  trouvée), repos > 60–90 s, fréquence à volume égal, full body vs split, EMG ≠ croissance.
