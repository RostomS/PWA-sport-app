# Prompt de reprise — Nutrition : de la cible calorique au journal alimentaire

> À ingérer tel quel au début de la prochaine session. Écrit le 2026-12-08 après une passe de
> recherche (sources en bas, avec niveau de preuve). L'app est en **v24**. Lire d'abord `AUDIT.md`
> (architecture, process de release), `DESIGN.md` (système « Cadran », sections v21/v22/v24) et
> `js/nutrition.js` (modèle énergie existant). **Avancement (v25)** : palier A en grande partie fait (journal par repas, CIQUAL embarquée, portions, récents/favoris/« comme hier », aliments perso, macros, protéines par repas, jours complets), B3 fait (projection dynamique), C1 fait en saisie EAN + caméra hors iOS (accord réseau implicite de l'utilisateur : « complet tel que Foodvisor »), dépense du jour pas + séances. Reste : poids tendance (B1), bilan hebdo proposant un ajustement (B2), pause de régime (B4), recettes multi-ingrédients, saisie en langage naturel (C2), mode « protéines d'abord » et question de motivation (§4). Ci-dessous, le texte d'origine. Poser les
> questions du §7 avant d'écrire une ligne.

---

## 0. Rôle, règles, état de départ

Tu reprends **Chronographe**, PWA de musculation 100 % locale (vanilla JS, IndexedDB, SW, aucun
build). Règles héritées, toujours valables :

- Hors-ligne d'abord : aucun CDN, aucune police externe. **Un appel réseau au runtime est une
  exception qui exige l'accord explicite de l'utilisateur** (cf. §7 Q1) ; s'il est accordé : opt-in,
  désactivable, mis en cache, jamais bloquant.
- Ne pas casser les hooks (`data-action`, `data-nav`, ids). Pas de bump de schéma IndexedDB
  (`DB_VERSION = 2`) : nouvelles données dans `meta`.
- Logique pure (sans DOM) dans `js/nutrition.js` ; rendu dans `ui.js`.
- Cadran : vermillon = en cours, **volt = PR seulement**, ambre = avertissement. **Jamais de rouge
  « dépassement »** pour la nourriture (cf. §4 garde-fous).
- Release : bump `CACHE` (sw.js) + `APP_VERSION` (app.js), tout nouveau fichier dans `ASSETS` et
  `index.html`, lancer toutes les suites `tools/e2e*.js` + une nouvelle `tools/e2e-food.js`, 0 erreur
  console, push branche de travail **et** fast-forward de `claude/document-review-application-6zxa5n`.
- Posture : ingénieur sceptique, niveaux de preuve affichés, simplifications déclarées.
- Contrainte budget : si la limite approche, **faire un point d'étape** (fichier + commit) pour
  qu'un autre modèle reprenne.

**Ce qui existe déjà (v22–v23)** — `window.Energy` :
- Cible : Mifflin-St Jeor (ou Katch-McArdle si % gras) × facteur d'activité, OU BMR×1,1 + kcal
  actives importées. Arrondi 50 kcal, fourchette ±10 %.
- Boucle adaptative : ≥ 14 jours d'apport sur 28 + pente de poids → maintenance observée
  `= apport moyen − pente/sem × 7700 / 7`.
- Journal : `State.energy.days['YYYY-MM-DD'] = {kcalIn, protein, activeKcal, steps, src}` —
  **uniquement des totaux du jour**, saisis à la main ou importés par Raccourci iOS.
- UI : Progrès → section « Énergie » ; carte d'accueil si profil complet.

**Le manque que l'utilisateur pointe** : on donne une cible mais rien pour *atteindre* la cible
avec ce qu'on mange. Pas d'aliments, pas de repas, pas de protéines par repas.

---

## 1. Ce que disent les sources (et où ça casse)

### 1.1 Le journal alimentaire est un instrument biaisé — systématiquement
- Méta-analyse sur 31 études à l'eau doublement marquée (McKenzie 2021, AJCN) : sous-estimation
  moyenne d'environ −1 300 kJ/j (questionnaires) à −2 650 kJ/j (rappel 24 h), soit ~300–630 kcal/j.
  **Preuve forte.**
- À l'échelle individuelle, des sous-déclarations de 50 % ne sont pas rares ; l'écart-type
  individuel tourne autour de 20 %. Les caractéristiques de la personne (IMC, restriction,
  désirabilité sociale) pèsent plus que l'outil. **Preuve forte.**
- **Conséquence de conception (le point le plus important du document)** : la boucle adaptative
  calcule la maintenance *à partir de l'apport déclaré*. Si le biais de déclaration est **constant**
  (on oublie toujours ~20 %), la maintenance observée hérite du même biais et la cible reste
  **cohérente dans l'échelle de l'utilisateur** : « mange ce que tu notes ». C'est pour cela que
  l'approche MacroFactor fonctionne malgré des journaux imparfaits. Elle casse quand le biais
  **varie** : semaines « propres » vs week-ends non notés, changement de méthode (estimation → pesée).
  → Il faut mesurer la **régularité du journal**, pas seulement la quantité notée.

### 1.2 La règle des 7 700 kcal/kg
- Elle surestime la perte de poids **en projection** parce qu'elle ignore l'adaptation (la dépense
  baisse avec le poids) — Hall 2008, Hall & Chow 2013, analyse CALERIE. **Preuve forte.**
- Nuance que le code actuel doit garder en tête : en **calcul rétrospectif** sur 28 jours (ce que
  fait `Energy.observed`), l'erreur est faible. Le vrai risque est ailleurs :
  1. toute **projection de date** (« objectif atteint le… ») avec 7 700 constant ;
  2. en **prise de masse avec entraînement**, une partie du gain est maigre (~1 800 kcal/kg contre
     ~9 400 pour le gras) : 7 700 surestime l'énergie stockée, donc **sous-estime la maintenance**.
     Simplification déclarée : on ne connaît pas la composition du gain sans mesure ; garder 7 700
     mais l'afficher comme hypothèse.

### 1.3 Ce qui fait tenir un suivi
- Revue de 59 études (Raber 2021) : l'auto-surveillance aide, à intensité faible **comme** forte.
  **Preuve modérée.**
- Moins de la moitié des gens tiennent encore leur journal après la 10ᵉ semaine. **Preuve modérée.**
- Le meilleur indicateur d'adhérence lié à la perte de poids : **nombre de jours avec ≥ 2 prises
  alimentaires notées** (R² = 0,27) — mieux que le total de kcal noté. **Preuve modérée (une étude).**
- Les définitions d'adhérence varient beaucoup selon les études → ne pas surinterpréter un seuil.

### 1.4 Protéines par repas
- Schoenfeld & Aragon 2018 (revue narrative) : viser **~0,4 g/kg par repas sur ≥ 4 repas** pour
  atteindre ≥ 1,6 g/kg/j ; jusqu'à ~0,55 g/kg/repas pour le haut de 2,2 g/kg/j. Le « plafond de
  25 g » vient de protéines rapides isolées ; au-delà, l'excédent est en partie oxydé, pas perdu.
  **Preuve modérée** : basée sur la synthèse protéique aiguë et le bilan corps entier, pas sur des
  études d'hypertrophie à long terme. Le total quotidien reste le levier n° 1 ; la répartition est
  un réglage de second ordre. → l'afficher comme tel.

### 1.5 Pauses de régime (diet breaks)
- MATADOR (Byrne 2018, n = 51 hommes obèses) : 8 × 2 semaines de restriction (67 % de la
  maintenance) alternées avec 2 semaines à l'équilibre → 14,1 vs 9,1 kg perdus, plus de gras perdu,
  adaptation métabolique ajustée plus faible. **Preuve limitée** : petit effectif, hommes obèses
  seulement, durée totale doublée. Extrapolation à un pratiquant sec en sèche = **non démontrée**.
  → Proposer la pause comme outil d'adhérence, pas comme accélérateur métabolique.

### 1.6 Estimer sans peser
- Méthode « main » : Gibson 2016 — la largeur de doigt donne 80 % des estimations à ±25 % pour les
  aliments géométriques (contre 29 % avec les mesures ménagères). Peu d'autres validations ;
  **aucune étude de validation trouvée pour la méthode commerciale paume/poing/pouce**. **Preuve
  faible.** → utilisable, mais toujours marqué « estimation ».

### 1.7 Photo + IA
- Test NIH présenté à Nutrition 2026 (préliminaire, non publié) : 4 applis grand public
  (MyFitnessPal, Lose It!, Cal AI, Appediet) sous-estiment de **~250–345 kcal par repas**, environ
  **un tiers**, pire sur les plats gras. Revue systématique des méthodes de recherche : erreur
  relative de 0,1 à 38 % selon la simplicité du plat. **Preuve préliminaire mais convergente.**
- En plus : exige le cloud (photos de repas = données personnelles) et casse le hors-ligne.
  → **Écarté** (cf. §5).

### 1.8 Bases de données d'aliments
- **CIQUAL (ANSES)** : version du 19/11/2025, **3 484 aliments × 74 constituants**, données
  ouvertes, aliments génériques (riz cuit, blanc de poulet…). Données publiées sur
  recherche.data.gouv. Licence : Licence Ouverte pour les éditions précédentes ; **les conditions
  de l'édition 2025 restent à vérifier** avant d'embarquer.
- **Open Food Facts** : produits de marque par code-barres, licence **ODbL** (attribution +
  partage à l'identique de la *base* si on la redistribue ; les simples consultations sont OK).
  Lecture produit limitée à **100 requêtes/min**, CORS annoncé dans la doc v2, `status: 0` si
  produit inconnu. Données participatives : qualité variable (valeurs manquantes, unités
  incohérentes).
- **USDA FoodData Central** : non retenu en priorité (aliments américains, unités et produits moins
  pertinents pour un utilisateur français).

### 1.9 Scanner un code-barres dans une PWA iPhone
- `BarcodeDetector` : **non supporté** sur Safari iOS en pratique (désactivé par défaut depuis
  17.0, et des rapports disent qu'il ne marche plus même activé).
- Alternative : **zxing-wasm** (port WebAssembly de ZXing C++), ~1,0 Mo (lecteur seul) à 1,5 Mo.
  Doit être **vendu dans le dépôt** (pas de CDN) et mis en cache à la demande.
- **Risque majeur non vérifié** : l'accès caméra (`getUserMedia`) dans une PWA iOS installée sur
  l'écran d'accueil a un historique de bugs. **À tester sur l'iPhone réel avant d'investir.**

### 1.10 Risque troubles alimentaires
- Utilisateurs de compteurs de calories : plus de restriction et de préoccupation alimentaire
  (Simpson & Mazzeo 2017, n = 493) ; ~40 % d'hommes utilisateurs de MyFitnessPal disent que l'appli
  a contribué à des symptômes (2019) ; en clinique TCA (n = 105, 2017), plus la personne attribue un
  rôle à l'appli, plus ses symptômes sont élevés. Le risque est plus
  élevé quand la **motivation est l'apparence ou le poids** plutôt que la santé.
- **Toutes ces données sont corrélationnelles** (sens causal inconnu : l'appli aggrave-t-elle, ou
  les personnes à risque sont-elles attirées par l'appli ?). Échantillons surtout jeunes et
  étudiants.
- Qualitatif : ce qui déclenche, c'est la **quantification excessive**, l'usage compulsif et
  certains retours (rouge, « dépassé », séries cassées).

---

## 2. Direction proposée : « Assiette » — nutrition au service de l'entraînement

**Thèse.** Pas un clone de MyFitnessPal. Une nutrition **protéines d'abord**, **honnête sur la
précision**, **tolérante aux trous**, et branchée sur ce que l'app sait déjà (poids, séances,
objectifs). Le journal sert la boucle adaptative et l'adhérence, pas la quête de la valeur exacte.

Trois principes qui en découlent :
1. **La régularité prime sur la précision** (§1.1, §1.3) : un journal approximatif mais constant
   donne une meilleure boucle adaptative qu'un journal précis un jour sur trois.
2. **Le minimum utile d'abord** : protéines + kcal ; glucides/lipides/fibres disponibles, jamais
   imposés.
3. **Aucune punition** : fourchettes au lieu de chiffres « restants », pas de rouge, pause possible.

---

## 3. Fonctionnalités, par paliers

### Palier A — Journal par repas, 100 % hors-ligne (MVP)

**A1. Journal par prise alimentaire.** Une journée = des prises (« matin », « midi », « soir »,
« collation », ou libellé libre). Chaque entrée : aliment ou saisie rapide, quantité, kcal,
protéines (+ glucides, lipides, fibres si connus), marqueur `est: true` si estimé. Les totaux
remplissent `days[d].kcalIn / protein` avec `src: 'log'` → **toute la boucle existante continue de
marcher sans changement**. Règle : si le jour a déjà un total importé, le journal détaillé
l'emporte uniquement s'il est plus complet (à trancher, cf. §6 risques).

**A2. Base CIQUAL embarquée.** Sous-ensemble : nom, groupe, kcal, protéines, glucides, lipides,
fibres pour 100 g. Fichier statique `data/ciqual.json` (taille à mesurer ; ordre de grandeur
attendu quelques centaines de Ko, à vérifier), chargé à la demande, ajouté à `ASSETS`. Recherche
insensible aux accents, tolérante (« poulet » → « blanc de poulet cuit »), plus une table de
synonymes courts écrite à la main pour les 100 aliments les plus fréquents en musculation.

**A3. Portions intelligentes.** Grammes par défaut ; unités usuelles (1 œuf ≈ 50 g, 1 tranche de
pain, 1 pot de 125 g) ; **mode main** (paume, poing, pouce, poignée) toujours marqué « estimation »
(§1.6). Possibilité de préciser « cru » ou « cuit » (piège classique du riz et des pâtes).

**A4. Réduire la friction (c'est là que se joue l'adhérence).** Récents, favoris, **« recopier
hier »** et « recopier ce repas », **repas enregistrés** (recettes = somme d'ingrédients, avec
le poids final cuit pour en déduire une valeur aux 100 g). Saisie rapide kcal/protéines conservée.

**A5. Modes de suivi.** `complet` / `protéines d'abord` (seules les protéines sont visibles, les
kcal sont calculées en arrière-plan) / `totaux` (l'existant) / `pause`. L'utilisateur change de
mode quand il veut, sans perdre d'historique.

**A6. Protéines par repas.** Mini-cadran par prise alimentaire : 0,4 g/kg = un repas « plein ».
Affiche le nombre de repas qui atteignent le seuil sur la journée. Texte explicatif avec le niveau
de preuve (§1.4) : « réglage fin, le total quotidien compte d'abord ».

**A7. Indicateur d'adhérence honnête.** Compter les **jours avec ≥ 2 prises notées** sur
7 et 28 jours (§1.3) — c'est ce chiffre qui conditionne la fiabilité de la boucle adaptative, et
l'interface doit le dire : « 11/14 jours exploitables → maintenance fiable ».

### Palier B — Une dépense plus juste et un coach hebdomadaire

**B1. Poids tendance.** Moyenne exponentielle (α ≈ 0,1) des pesées, avec imputation des jours
manquants ; courbe brute en points, tendance en trait. Remplace la pente brute par la pente de la
tendance dans `observed()`.

**B2. Bilan hebdomadaire (check-in).** Une fois par semaine : maintenance estimée, écart à la
vitesse visée, **proposition** d'ajustement (pas d'application automatique), avec un pas limité
(ordre de grandeur ±100–150 kcal, à calibrer) pour éviter les oscillations. L'utilisateur valide ou
refuse. Avertissement si la semaine a peu de jours exploitables (A7).

**B3. Projections honnêtes.** Toute date d'atteinte d'objectif utilise un modèle dynamique
simplifié (la dépense baisse avec le poids) et s'affiche en **fourchette**. Plus jamais de date
calculée avec 7 700 constant (§1.2).

**B4. Pause de régime.** Bouton « 1–2 semaines à la maintenance » pendant une sèche : la cible
passe à la maintenance, l'objectif de poids est mis en attente sans être « raté ». Présenté comme
outil d'adhérence (§1.5).

**B5. Jours d'entraînement / de repos (optionnel).** Répartir la même moyenne hebdomadaire avec
plus de glucides les jours de séance. **Preuve faible** pour un bénéfice sur la composition
corporelle ; intérêt surtout de confort. Désactivé par défaut.

### Palier C — Réseau et capteurs (nécessite l'accord §7 Q1)

**C1. Code-barres → Open Food Facts.** D'abord **saisie manuelle des chiffres EAN** (marche
partout), puis scanner caméra via zxing-wasm si le test iPhone (§1.9) est concluant. Requête OFF
uniquement sur action explicite, réponse **mise en cache localement** (l'aliment devient un aliment
personnel), attribution ODbL visible, message clair si `status: 0` ou valeurs manquantes
(proposition de compléter à la main). Aucune donnée personnelle envoyée : seulement le code EAN.

**C2. Saisie en langage naturel, locale.** « 200 g riz cuit, 2 œufs, 1 yaourt » → analyseur local
(quantité + unité + recherche CIQUAL/synonymes), avec confirmation ligne par ligne. Pas de LLM.

**C3. Import d'apport depuis Santé.** Déjà possible via le Raccourci (`in=`, `prot=`) ; à garder
comme voie pour ceux qui notent ailleurs.

---

## 4. Garde-fous (transverses, non négociables)

- **Pas de rouge, pas de « dépassé »** : une journée au-dessus de la fourchette est neutre
  (encre), la semaine compte plus que le jour. Pas de séries qui se cassent.
- **Plancher** : la cible ne descend jamais sous le BMR estimé ; message ambre si l'utilisateur
  force une cible très basse.
- **Pause à un tap**, sans perte d'historique ni culpabilisation ; masquage possible de tous les
  chiffres de kcal (mode protéines d'abord).
- **Motivation** : au premier usage, demander (facultatif) « pourquoi tu suis ton alimentation ? »
  (performance / santé / silhouette) — le risque est plus élevé quand c'est la silhouette ou le
  poids (§1.10) ; dans ce cas, proposer par défaut le mode protéines d'abord. Ne jamais
  diagnostiquer.
- **Transparence** : chaque chiffre affiché porte son incertitude (fourchette, « estimé », nombre
  de jours exploitables).
- **Vie privée** : rien ne quitte l'appareil hors C1, et C1 n'envoie qu'un code EAN.

---

## 5. Modèles alternatifs envisagés et écartés

| Option | Pourquoi écartée |
|---|---|
| Clone MyFitnessPal (grosse base participative en ligne) | Casse le hors-ligne, base participative bruitée, friction maximale ; le gain de précision est mangé par le biais de déclaration (§1.1). |
| Photo + IA | ~⅓ de sous-estimation (§1.7), cloud obligatoire, photos de repas envoyées à un tiers. |
| Rester aux totaux quotidiens (statu quo) | Ne répond pas à la demande ; ne permet ni la répartition des protéines, ni les repas réutilisables. |
| Macros seulement, sans kcal | Séduisant pour le risque TCA, mais casse la boucle adaptative. Repris partiellement via le mode « protéines d'abord » (kcal calculées en arrière-plan). |
| Ajustement automatique de la cible | Retire le contrôle à l'utilisateur et oscille quand le journal est irrégulier ; remplacé par une proposition à valider (B2). |

---

## 6. Modèle de données, emplacement UI, risques techniques

**Données (store `meta`, pas de bump de schéma)** :
- `food-YYYY-MM` : `{ 'YYYY-MM-DD': [ {id, meal, foodId|null, label, g, kcal, p, c, f, fib, est, t} ] }`
  → découpé **par mois** pour éviter de réécrire un gros enregistrement à chaque saisie.
- `foods-custom` : aliments personnels + cache OFF (`{id, name, per100:{kcal,p,c,f,fib}, src:'user'|'off', ean?}`).
- `food-prefs` : `{mode, mealNames, favs:[], recipes:[{id,name,items,cookedG}], motive}`.
- Les totaux continuent d'alimenter `energy.days` → `Energy.observed/target` inchangés (A1).
- Export JSON : ajouter ces clés.

**UI** : option 1 — un onglet « Repas » dans la tabbar (coûte une place, cf. §7 Q3) ; option 2 —
entrée depuis la carte d'accueil Énergie + section Progrès (zéro onglet en plus, un tap de plus).
Feuille d'ajout : recherche en haut, récents/favoris en dessous, quantité en gros chiffres `.big-num`.

**Risques (où ça casse)** :
- Taille et licence CIQUAL 2025 (à vérifier avant tout) ; temps de recherche plein texte sur
  ~3 500 lignes en JS sur iPhone (probablement OK, à mesurer).
- Double comptage entre total importé (Raccourci) et journal détaillé le même jour.
- Fuseau horaire et repas après minuit (dîner à 0 h 30 = quel jour ?).
- Caméra en PWA iOS standalone (§1.9) : à prouver avant de coder C1.
- Migration : les jours déjà saisis en totaux doivent rester valides et visibles.

**Ordre de travail proposé** : vérifier licence et taille CIQUAL → A1 + A2 + A4 (le cœur) → A5 +
A6 + A7 → garde-fous §4 → B1 + B2 → B3 + B4 → (si accord) C1 en saisie manuelle EAN → test caméra
iPhone → scanner. Un commit/release par bloc, tests e2e à chaque fois.

---

## 7. Questions à poser à l'utilisateur avant de coder

1. **Réseau** : acceptes-tu une exception au « zéro appel réseau » pour Open Food Facts, en opt-in,
   uniquement le code-barres envoyé ? (Sinon : palier C abandonné, CIQUAL + aliments perso seuls.)
2. **Précision** : tu pèses tes aliments, tu estimes, ou les deux selon les jours ? (Décide si le
   mode main et les unités usuelles sont prioritaires.)
3. **Place** : un onglet dédié « Repas », ou une entrée depuis l'accueil/Progrès ?
4. **Mode par défaut** : complet ou protéines d'abord ?
5. **Test iPhone** : peux-tu tester une page de scan caméra sur l'iPhone, en PWA installée, avant
   qu'on investisse dans le scanner ?

## Sources

- McKenzie et al. 2021, AJCN — sous-déclaration vs eau doublement marquée : https://pmc.ncbi.nlm.nih.gov/articles/PMC8106762
- Sous-déclaration individuelle : https://pubmed.ncbi.nlm.nih.gov/7869932/ ; caractéristiques des participants : https://pubmed.ncbi.nlm.nih.gov/11348556/
- Hall 2008 : https://pmc.ncbi.nlm.nih.gov/articles/PMC2376744 ; Hall & Chow 2013 : https://pmc.ncbi.nlm.nih.gov/articles/PMC3859816 ; CALERIE : https://pmc.ncbi.nlm.nih.gov/articles/PMC4024447
- MacroFactor, méthode de dépense : https://help.macrofactorapp.com/dashboard/expenditure , https://macrofactor.com/expenditure-v3/
- Raber 2021 (auto-surveillance) : https://dx.doi.org/10.1017/S136898002100358X ; abandon après 10 semaines : https://pubmed.ncbi.nlm.nih.gov/35664248/ ; jours ≥ 2 prises : https://pmc.ncbi.nlm.nih.gov/articles/PMC8928602 ; définitions d'adhérence : https://pubmed.ncbi.nlm.nih.gov/30115555/
- Schoenfeld & Aragon 2018 : https://pmc.ncbi.nlm.nih.gov/articles/PMC5828430
- MATADOR, Byrne 2018 : https://pmc.ncbi.nlm.nih.gov/articles/PMC5803575
- Méthode main, Gibson 2016 : https://pmc.ncbi.nlm.nih.gov/articles/PMC4976119
- Photo-IA, test NIH (préliminaire) : https://www.news-medical.net/news/20260726/Photo-based-calorie-tracking-apps-fall-short-in-estimating-meal-nutrition.aspx ; revue IA : https://pmc.ncbi.nlm.nih.gov/articles/PMC10836267/
- CIQUAL 2025 : https://www.anses.fr/fr/actualite/table-ciqual-nouvelle-version-enrichie-plus-representative
- Open Food Facts API : https://openfoodfacts.github.io/openfoodfacts-server/api ; licence : https://openfoodfacts.github.io/documentation/docs/Product-Opener/api/tutorials/license-be-on-the-legal-side/
- BarcodeDetector : https://caniuse.com/mdn-api_barcodedetector ; WebKit : https://bugs.webkit.org/show_bug.cgi?id=281848 ; zxing-wasm sur iOS : https://dev.to/ilhannegis/barcode-scanning-on-ios-the-missing-web-api-and-a-webassembly-solution-2in2
- TCA : Simpson & Mazzeo 2017 : https://pubmed.ncbi.nlm.nih.gov/28214452/ ; hommes MFP : https://pubmed.ncbi.nlm.nih.gov/30772765/ ; clinique : https://pubmed.ncbi.nlm.nih.gov/28843591/ ; revue : https://pubmed.ncbi.nlm.nih.gov/39671845/
