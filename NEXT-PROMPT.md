# Prompt de reprise — Objectifs, Profil & IMC, Calories, Bibliothèque d'illustrations

> À ingérer tel quel au début de la prochaine session. Écrit le 2026-12-08 à partir de
> recherches faites ce jour-là (sources en bas). L'app est en **v18** ; lire d'abord
> `AUDIT.md` (architecture, hooks, process de release) puis `DESIGN.md` (système « Cadran »).

---

> **Avancement** : §1 Profil + IMC **fait en v19** ; §4 bibliothèque Everkinetic **faite en v20**
> (wger non intégré : hôte bloqué ici) ; §3 objectifs **faits en v21** ; §2 calories **faites en v22** (palier 1 : saisie + import par Raccourci/presse-papiers ; Capacitor non entrepris, décision utilisateur en attente). Science/« pourquoi » faits en v24. **Suite nutrition (journal alimentaire) : voir `NEXT-PROMPT-NUTRITION.md`.** Questions §6 2, 4 et 5 restées sans réponse : défauts appliqués (saisie facultative, pas de natif, 2 objectifs sur l'accueil). Le §6 question 1 a été tranchée par défaut : âge et sexe
> demandés, facultatifs, dans la feuille Profil (pas à l'onboarding).

## 0. Rôle et règles de travail

Tu reprends **Chronographe**, PWA de musculation 100 % locale (HTML/CSS/JS vanilla, IndexedDB,
service worker, aucun build). L'utilisateur veut quatre évolutions :

1. des **objectifs** qu'il se fixe lui-même ;
2. un **profil** (taille, poids, âge, sexe, poids cible) avec **IMC** ;
3. un **calculateur de calories**, connectable *à terme* aux données santé iPhone / Samsung ;
4. une **vraie bibliothèque d'illustrations animées** des mouvements, la plus complète possible,
   en cumulant plusieurs sources si elles sont pertinentes.

Règles non négociables (héritées, toujours valables) :

- 100 % hors-ligne : **aucun CDN, aucune police externe, aucun appel réseau au runtime**. Tout
  asset embarqué dans le dépôt et ajouté à `ASSETS` dans `sw.js` (ou mis en cache à la demande,
  voir §4.5).
- Ne pas casser les hooks (`data-action`, `data-nav`, ids). Ne pas changer le **schéma IndexedDB**
  (`DB_VERSION = 2`) : les nouvelles données vont dans le store `meta` (clés nouvelles) ou dans
  `settings`. Un bump de schéma ne se fait que si c'est inévitable, et alors avec migration testée.
- Logique pure dans `js/logic.js` (ou un nouveau `js/nutrition.js` pur, sans DOM), rendu dans `ui.js`.
- Système visuel « Cadran » : vermillon = ce qui est en cours, **volt = PR seulement** (un objectif
  atteint n'est PAS un PR : utiliser l'inversion encre/papier + l'aiguille, pas le volt), ambre =
  avertissement. Tokens et mouvement dans `css/app.css`.
- Release : bumper `CACHE` (`sw.js`) **et** `APP_VERSION` (`js/app.js`), lancer
  `tools/e2e.js` et `tools/e2e-behaviour.js` (+ un nouveau test pour ces features), 0 erreur
  console, captures clair / sombre / mouvement réduit, push sur la branche de travail **et**
  fast-forward de `claude/document-review-application-6zxa5n` (branche servie par Pages).
- Posture attendue par l'utilisateur : ingénieur sceptique, honnêteté sur l'incertitude,
  simplifications déclarées. Pas de chiffre santé présenté comme exact quand il est estimé.

**Avant de coder, pose à l'utilisateur les questions du §6** (elles changent ce que tu codes).

---

## 1. Profil + IMC

### Ce que disent les sources
- IMC = poids (kg) / taille (m)². Classes OMS adultes : < 18,5 insuffisance · 18,5–24,9
  normal · 25–29,9 surpoids · ≥ 30 obésité.
- **Limite majeure pour ce public** : l'IMC ignore la composition corporelle ; un pratiquant
  musclé est souvent classé « surpoids » avec peu de gras.
- **NICE NG246** recommande en complément le **rapport tour de taille / taille** :
  0,40–0,49 = pas de risque accru ; 0,50–0,59 = adiposité centrale accrue ; ≥ 0,60 = élevée.
  Utilisable chez les adultes très musclés (d'après le résumé du projet ; vérifier le texte final).

### Ce qu'il faut construire
- Étendre `settings.profile` (déjà `{goal, experience, weight}`) avec
  `{ sex, birthYear, heightCm, targetWeightKg, activityLevel, bodyFatPct? }`.
  Le **poids courant vient du store `body`** (dernière mesure), pas d'un champ dupliqué.
- Écran **Profil** (dans Réglages, carte « Mon corps » ; ou une feuille ouverte depuis l'onglet
  Progrès → Corps). **Permet enfin de modifier l'objectif** (masse / recomposition / sèche) —
  aujourd'hui il n'est réglable qu'à l'onboarding (manque signalé en v18).
- Onboarding : ajouter taille + année de naissance + sexe à l'étape poids (optionnels, « Passer »).
- Affichage IMC : valeur + classe OMS **+ une ligne d'avertissement explicite** (« l'IMC ne
  distingue pas muscle et gras ») ; si tour de taille mesuré (le store `body` a déjà `measures`),
  afficher le rapport taille/hauteur, présenté comme l'indicateur le plus fiable des deux.
- **Poids cible** : distance restante, et **projection de date** à partir de la tendance réelle
  des pesées (régression linéaire sur les 14–28 derniers jours, pas la dernière pesée seule ; les
  pesées quotidiennes bruitent de ±1 kg). Si tendance dans le mauvais sens ou trop peu de
  points : le dire, ne pas inventer de date.

---

## 2. Calculateur de calories

### Ce que disent les sources
- **Mifflin–St Jeor** est l'équation de métabolisme de repos la plus juste en moyenne dans les
  études de validation (≈ 70–82 % des sujets à ±10 % ; meilleure que Harris-Benedict, qui
  surestime) — **mais l'erreur reste > 10 % pour environ 1 personne sur 3**.
  `H : 10·kg + 6,25·cm − 5·âge + 5` · `F : 10·kg + 6,25·cm − 5·âge − 161`.
- **Katch–McArdle** (`370 + 21,6 · masse maigre kg`) quand le % de gras est connu ; pas
  trouvé de validation comparative solide → proposer seulement si `bodyFatPct` est renseigné,
  en signalant que la précision dépend de la mesure du % de gras.
- Dépense totale = MR × facteur d'activité (sédentaire 1,2 · léger 1,375 · modéré 1,55 ·
  actif 1,725 · très actif 1,9). **C'est le maillon le plus faible** (auto-déclaratif).
- Séance de muscu (2024 Adult Compendium) : 3,5 MET (enchaînement 8–15 reps), 5,0 MET
  (squat/soulevé), 6,0 MET (bodybuilding vigoureux). kcal ≈ MET × kg × heures. L'app connaît
  la durée réelle des séances → estimation de la dépense par séance possible, mais **ne pas
  l'additionner au facteur d'activité** (double comptage) : choisir l'un OU l'autre.
- Cibles :
  - **Sèche** : perte ≈ **0,5–1 % du poids de corps / semaine** pour préserver le muscle
    (Helms 2014) ; protéines **1,6–2,2 g/kg** (ISSN 2017 : 1,4–2,0 g/kg en général ;
    2,3–3,1 g/kg de masse maigre en déficit chez les pratiquants entraînés).
  - **Prise de masse** : pas de chiffre de surplus validé trouvé ; proposer un surplus modeste
    (≈ +5–10 % de la maintenance, ou +0,25–0,5 % du poids/semaine) en le **déclarant comme
    heuristique**, pas comme recommandation scientifique.
  - **Recomposition** : maintenance ± 0–10 %.

### Ce qu'il faut construire
- `js/nutrition.js` (pur) : `bmr(profile, kg)`, `tdee(...)`, `targetCalories(goal, ...)`,
  `macros(...)`, `sessionKcal(durationMin, kg, met)`, `weightTrend(body[])` (pente kg/semaine).
- **Boucle de rétroaction adaptative** (le vrai intérêt, et le mécanisme qui corrige l'erreur
  des formules) : après ≥ 2–3 semaines de pesées + apports saisis, recalculer la maintenance
  réelle = apports moyens − (variation de poids × ~7 700 kcal/kg ÷ jours). Afficher les deux
  valeurs (formule vs observée) et expliquer pourquoi elles diffèrent. Le 7 700 kcal/kg est
  lui-même une approximation (la variation précoce de poids est en partie de l'eau/glycogène) :
  le déclarer.
- Saisie des apports : **minimaliste** (kcal + protéines du jour, éventuellement par repas),
  pas une base d'aliments (hors périmètre, énorme, et données souvent sous licence).
- Placement : nouvelle section dans **Progrès** (« Énergie ») ou un 6e onglet ? → tab bar à 5
  déjà pleine : préférer une section + un raccourci depuis l'accueil. Ne pas ajouter d'onglet
  sans en discuter.

### Connexion iPhone / Samsung (« à terme ») — faits établis
- **Une PWA ne peut pas lire Apple Santé (HealthKit) ni Health Connect** : pas d'API web,
  même installée sur l'écran d'accueil.
- **Google Fit REST** est déprécié en 2026 (inscriptions fermées depuis mai 2024) → ne pas
  construire dessus.
- **Samsung Health** : soit via **Health Connect** (sync activable dans Samsung Health), soit
  via le Samsung Health Data SDK qui exige un **partenariat Samsung** pour distribuer. Les deux
  sont **natifs Android uniquement**.
- Donc trois paliers, à proposer dans cet ordre :
  1. **Maintenant, sans natif** : saisie manuelle + **import par Raccourci iOS**. Un Raccourci
     (« Rechercher des échantillons Santé » → énergie active / pas / poids du jour) peut ouvrir
     une URL de l'app, par ex. `…/index.html#sync?kcal=512&steps=8400&kg=78.2&date=2026-12-08`.
     L'app lit le hash au démarrage, propose d'enregistrer (confirmation, jamais silencieux),
     puis nettoie l'URL. Fournir le Raccourci comme lien iCloud **construit par l'utilisateur**
     avec un pas-à-pas dans l'app (on ne peut pas le générer depuis ici). Côté Android :
     équivalent possible via une app d'automatisation, à ne documenter que si demandé.
     Import de fichier (export Santé / CSV) en option.
  2. **Plus tard** : coque native **Capacitor** (plugin santé iOS + Android Health Connect)
     autour de la même app web. Implique Xcode/Mac, compte développeur Apple (payant),
     publication App Store / TestFlight — **décision de l'utilisateur**, hors de portée d'une
     session cloud.
  3. Agrégateur cloud (Terra, Sahha…) : **écarté** (contredit « zéro serveur, zéro compte »).
- Concevoir dès maintenant une **interface d'entrée unique** `Energy.ingest({date, activeKcal,
  steps, weightKg, source})` pour que manuel / Raccourci / natif alimentent le même modèle.

---

## 3. Objectifs

### Ce que disent les sources
- La fixation d'objectifs augmente l'activité physique (méta-analyses), quasi toutes avec des
  objectifs **spécifiques** ; le cadre **SMART est critiqué** (pas de base théorique solide).
- En moyenne ~**36 %** seulement des objectifs d'activité sont atteints ; un objectif raté
  peut faire baisser motivation et sentiment d'efficacité → l'app doit gérer l'échec
  **sans punir** (cohérent avec le ton actuel : « une pause n'efface rien »).

### Ce qu'il faut construire
- Store : `meta.goals` = liste `{ id, type, target, unit, exId?, muscle?, deadline?, createdAt,
  achievedAt?, archived? }`. Pas de bump de schéma.
- **Types** (tous calculables depuis les données existantes) :
  - *Performance* : atteindre X kg (charge ou e1RM) sur un exercice → `Logic.e1rmSeries`.
  - *Régularité / processus* : N séances par semaine pendant M semaines → `consistencyWeeks`.
  - *Volume* : N séries hebdo sur un muscle → `weeklyVolume`.
  - *Corps* : poids cible (lié au profil §1), tour de taille.
  - *Énergie* (après §2) : jours dans la cible calorique / protéines.
- Proposer **un objectif de résultat + un objectif de processus** en duo (ex. « Développé
  incliné 40 kg » + « 4 séances/sem »), le processus étant celui que l'utilisateur contrôle.
- UI : carte « Objectifs » sur l'accueil (1–3 max, jauge graduée façon cadran, % + reste),
  gestion complète dans Progrès. Création en feuille avec des **suggestions calculées**
  (e1RM actuel + ~5 %, etc.) plutôt qu'un formulaire vide.
- Atteinte : moment de mouvement dédié (aiguille qui boucle le tour + inversion), **pas volt**.
  Échéance dépassée : proposer de prolonger / ajuster / archiver, ton neutre.

---

## 4. Bibliothèque d'illustrations animées

### Résultat des recherches (vérifié sur les fichiers quand c'était possible)

| Source | Contenu | Licence | Verdict |
|---|---|---|---|
| **Everkinetic** (`github.com/everkinetic/data`) | **289 exercices**, chacun **2 poses SVG** (`relaxation` / `tension`) + PNG, consignes, muscles. `dist/svg` ≈ 12 Mo (non optimisé) | **CC BY-SA 4.0** (fichier LICENSE vérifié) | **Source principale.** Les SVG sont recolorables aux tokens du thème et animables hors-ligne (fondu/alternance des 2 poses). Bonne couverture de notre catalogue (développés, curls, extensions triceps, presse, hack squat, leg curl, mollets, T-bar, tractions, dips, fentes marchées…). |
| **wger** (`wger.de`) | Images d'exercices (et vidéos) communautaires, via API REST | **CC BY-SA** par image (champ licence + auteur sur chaque enregistrement ; certaines images viennent de Wikipédia avec leurs propres termes) | **Complément** pour les exercices absents d'Everkinetic. À télécharger et figer dans le dépôt au build, avec attribution par image. **wger.de est bloqué par le proxy de cet environnement** : demander l'autorisation d'hôte ou travailler depuis un clone. |
| **Illustrations SVG actuelles** (`js/illustrations.js`) | 10 schémas par pattern | maison | **Repli** pour tout exercice sans image (exercices perso compris). |
| free-exercise-db / wrkout exercises.json | 880 exos, 1 746 **photos** | texte Unlicense, **photos de provenance inconnue** (probablement bodybuilding.com, droits réservés ; le mainteneur ne sait pas) | **Écarté** pour les images. Le JSON texte est utilisable. |
| ExerciseDB / AscendAPI, dataset « Gym visual » (1 324 GIF) | GIF animés 180 px | **non commercial + attribution**, ou permission écrite de Gym visual ; « cloner n'est pas une licence » | **Écarté** : l'app est hébergée publiquement sur GitHub Pages = redistribution. Seul usage possible : licence achetée à Gym visual. |
| MuscleWiki API, WorkoutLabs, MoveKit, ExRx, WorkoutX | vidéos/GIF de qualité | payant, quotas, souvent en ligne ; termes de mise en cache non confirmés | **Écarté** sauf décision d'achat de l'utilisateur. |

Conclusion à présenter à l'utilisateur : **il n'existe pas de bibliothèque à la fois complète,
animée, de qualité vidéo ET librement redistribuable.** La meilleure option libre est
Everkinetic (+ wger) : des poses dessinées animées en 2 temps, pas des vidéos. Pour de vraies
animations type GIF/vidéo, il faut **payer une licence** (Gym visual est l'option la plus
directe puisqu'elle accepte déjà la redistribution sous conditions).

### Ce qu'il faut construire
1. Script `tools/import_everkinetic.py` (lancé à la main, pas au runtime) : lit
   `dist/exercises.json`, sélectionne les exercices **mappés** au catalogue (`js/data.js`,
   51 exos) + une sélection utile pour la bibliothèque, **optimise** les SVG (retirer le fond
   blanc `M0 0h167v175H0V0` du premier path, `fill` → `currentColor`/classes du thème,
   arrondir les coordonnées, viser < 6 Ko/pose), écrit `illu/ek/<id>-a.svg` / `-b.svg` et un
   index `js/illu-index.js` (`{exId: {src:'ek', a, b, author, license}}`).
2. Table de correspondance **revue à la main** (`exId` app → id Everkinetic), avec un champ
   `confidence` ; ne jamais mapper « à peu près » un mouvement différent (ex. coude : ne pas
   illustrer un exercice `elbowUnsafe` par la variante barre droite).
3. `ILLU.svgFor` devient : image de bibliothèque si mappée, sinon schéma maison.
   **Animation** : deux poses superposées, alternance en fondu croisé (CSS, `opacity` seule,
   ~1,6 s par cycle, `ease-in-out`), **figée sur la pose « tension » en mouvement réduit**,
   et en pause quand la carte est hors écran (`IntersectionObserver`) pour la batterie.
4. Poids : ne pas tout mettre dans `ASSETS` (le précache bloquerait l'installation) —
   précacher les illustrations du **programme actif**, les autres en cache-first à la demande
   (la stratégie actuelle de `sw.js` le fait déjà pour les non-JS/CSS). Ne pas changer la
   stratégie du SW au-delà de ça.
5. **Attribution CC BY-SA** obligatoire : écran « Crédits » dans Réglages (Everkinetic, Greg
   Priday, licence, lien ; wger + auteur par image). Les SVG modifiés restent **CC BY-SA 4.0**
   (share-alike) : le dire dans `README.md` et un `illu/LICENSE`. Le code de l'app n'est pas
   contaminé (œuvres séparées), mais le signaler.
6. Créer/éditer un exercice : permettre de choisir une illustration de la bibliothèque (picker).

---

## 5. Ordre de travail proposé

1. Profil + IMC + édition de l'objectif (petit, débloque §2 et §3).
2. Bibliothèque Everkinetic (gros gain visible, indépendant).
3. Objectifs.
4. Calories (formules + saisie + boucle adaptative), puis import Raccourci.
5. Chaque étape = une version (v19, v20…), testée et poussée séparément, pour que
   l'utilisateur puisse l'essayer sur iPhone entre deux.

## 6. Questions à poser à l'utilisateur avant de coder

1. Sexe et année de naissance : OK de les demander (nécessaires à Mifflin-St Jeor) ?
2. Calories : veut-il vraiment **saisir ses apports** chaque jour (sinon le calculateur reste
   une estimation statique, sans boucle adaptative) ?
3. Illustrations : se contenter du libre (poses Everkinetic animées en 2 temps) ou budget pour
   une licence (Gym visual / autre) pour de vraies animations ?
4. Coque native Capacitor « à terme » : a-t-il un Mac et accepte-t-il le compte développeur
   Apple payant ? (Sinon on s'arrête à l'import par Raccourci.)
5. Objectifs sur l'accueil : combien au maximum (proposer 2) ?

## 7. Points de vigilance (où ça casse)

- Fausse précision : afficher les calories arrondies à 50 kcal et en fourchette tant que la
  boucle adaptative n'a pas assez de données.
- Double comptage activité (facteur d'activité + kcal de séance + énergie active importée) :
  une seule source de vérité pour la dépense d'activité, choisie explicitement.
- IMC chez un pratiquant musclé : jamais de message alarmant basé sur l'IMC seul.
- Données santé = sensibles : restent dans IndexedDB, incluses dans l'export JSON, jamais
  envoyées ailleurs. Le hash `#sync` est nettoyé après lecture (historique du navigateur).
- Le précache : ne pas gonfler `ASSETS` au point de casser l'installation / la mise à jour.

## Sources

- Everkinetic data (CC BY-SA 4.0) — https://github.com/everkinetic/data
- wger (AGPL code, données CC BY-SA) — https://wger.readthedocs.io/ ; https://github.com/wger-project/wger
- free-exercise-db — https://github.com/yuhonas/free-exercise-db ; provenance des images :
  https://github.com/Kaandroids/benchbite/issues/702 , https://github.com/bjossinn/liftcircle/pull/37
- Dataset Gym visual / ExerciseDB — https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/NOTICE.md ;
  https://oss.exercisedb.dev/docs ; https://repdb.co/blog/exercisedb-alternatives-2026/
- MuscleWiki API — https://api.musclewiki.com/ ; WorkoutLabs — https://workoutlabs.com/exercise-illustrations-licensing/
- PWA et données santé — https://sahha.ai/blog/can-a-web-app-read-apple-health/ ;
  https://capacitorjs.com/docs/apis/health-fitness
- Google Fit déprécié — https://developers.google.com/fit ;
  https://developer.android.com/health-and-fitness/health-connect/migration/fit/faq
- Samsung Health — https://developer.samsung.com/health/data/process.html ;
  https://developer.samsung.com/health/blog/accessing-samsung-health-data-through-health-connect
- Raccourcis iOS / Santé — https://www.positioniseverything.net/apple-health-data-api-build-a-free-shortcut-export-pipeline/
- Mifflin-St Jeor (validation) — https://pubmed.ncbi.nlm.nih.gov/12963943/ ;
  https://pubmed.ncbi.nlm.nih.gov/23631843/ ; https://pmc.ncbi.nlm.nih.gov/articles/PMC7299486
- Helms et al. 2014 — https://pmc.ncbi.nlm.nih.gov/articles/PMC4033492 ;
  mise à jour — https://pmc.ncbi.nlm.nih.gov/articles/PMC7052702
- ISSN protéines 2017 — https://pubmed.ncbi.nlm.nih.gov/28642676/
- 2024 Adult Compendium — https://pacompendium.com/conditioning-exercise ;
  https://pubmed.ncbi.nlm.nih.gov/38242596/
- NICE NG246 (taille/hauteur) — https://www.nice.org.uk/guidance/NG246/chapter/identifying-and-assessing-overweight-obesity-and-central-adiposity
- Objectifs — https://pubmed.ncbi.nlm.nih.gov/35094640/ ; https://pubmed.ncbi.nlm.nih.gov/41507513/ ;
  https://researchportal.bath.ac.uk/en/publications/the-effectiveness-of-multi-component-goal-setting-interventions-f/
