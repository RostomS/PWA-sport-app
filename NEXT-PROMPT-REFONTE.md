# PROMPT — Refonte de Chronographe (v29 → v35)

> À ingérer tel quel par le modèle qui exécute la refonte. Lis d'abord `AUDIT.md`, puis `DESIGN.md`.
> État de départ : v28, 460 tests verts, `node tools/repro-audit.js` → 0 corrigé sur 17.

## 1. Mission

Refondre Chronographe, PWA de musculation et nutrition 100 % locale, pour qu'elle soit **juste avant d'être riche**. Une fonction n'entre que si les données qu'elle utilise sont fiables et si elle change une décision pendant la séance, le repas ou le bilan.

**Utilisateur** : iPhone, app installée sur l'écran d'accueil, clavier français. Pratiquant avec un **valgus du coude** : jamais d'exercice `elbowUnsafe` proposé par défaut. Il cuisine. Il veut comprendre le pourquoi, avec le niveau de preuve.

## 2. Règles non négociables

1. **Aucune perte de données.** Toute migration sauvegarde l'état précédent avant d'écrire, est rejouable, et est testée depuis une base v28 remplie.
2. **Local, hors ligne, sans compte, sans CDN.** Seule sortie réseau : le numéro EAN vers Open Food Facts, sur action de l'utilisateur.
3. **Aucun coût ajouté** : pas d'API payante, pas de serveur, pas de licence à acheter.
4. **Vanilla JS, sans build ni framework.** 700 séances s'affichent en 15 ms : la vitesse ne justifie rien d'autre.
5. **Charte « Cadran »** : vermillon = en cours, volt = record seulement, ambre = attention, jamais de rouge pour « dépassé ». `prefers-reduced-motion` respecté.
6. **Preuves honnêtes.** Une étude se vérifie avant d'être citée dans l'app, avec son niveau. Un seuil choisi par nous est présenté comme un choix.
7. **Pas de culpabilisation**, pas de série à ne pas briser, pas de diagnostic médical.
8. Interface en français, phrases courtes, tutoiement.

## 3. Décisions prises par défaut

L'utilisateur peut les renverser. Sans avis contraire, exécuter ainsi, sans bloquer.

| Sujet | Décision | Pourquoi | Ce qui la renverserait |
|---|---|---|---|
| App native | Rester en PWA ; tout accès aux données passe par `Store` pour garder la porte ouverte | Le natif n'apporte que quatre choses : Santé en direct, rappels app fermée, écran verrouillé, montre | Il en veut une ; il faut alors un compte Apple payant et un Mac ou une compilation en ligne |
| Visuels | Repère lisible en 3 s pendant la séance, détail dans la fiche | Marche pour les deux usages possibles (entre les séries, ou avant) | Il dit ne les regarder que chez lui |
| Navigation | **4 onglets** : Aujourd'hui, Programme, Progrès, Nutrition. Volume va dans Progrès, Réglages derrière une icône d'en-tête | 6 onglets de 63 px aujourd'hui | — |
| Modules ES | Non : scripts classiques découpés par domaine | 460 tests lisent les globales `Store`, `Logic`… ; gain faible, risque réel | Passage au natif |

## 4. Phases

Une phase = une version livrée, tests verts, `REFONTE-ETAT.md` à jour (fait, reste, pièges). **Ne pas entamer une phase si elle risque de ne pas être finie** : mieux vaut s'arrêter sur une version propre.

### Phase 0 — v29 « Juste » : aucune nouveauté, que de la confiance

- **Nombres** : une seule fonction `parseNum` (virgule, point, espaces, espaces insécables) pour *tous* les champs, et `fmtNum` pour tout affichage. Interdire `parseFloat` et `+el.value` ailleurs ; un test grep le vérifie. Les disques deviennent des pastilles à cocher, plus un champ texte.
- **Reps** : ✓ enregistre ce que le champ affiche. La référence est la même série de travail de la dernière séance, échauffements exclus.
- **Démarrage** : un programme vide affiche un état vide. L'écran d'erreur propose toujours « Exporter mes données ».
- **Santé** : sous un IMC de 18,5, ou si la cible y mène, pas de déficit : maintenance, explication courte, suggestion d'en parler à un professionnel.
- **Coude** : remplacer `ezBarTriceps` dans `ull_up_b` par son `replaceWith`. Un test interdit tout `elbowUnsafe` dans les programmes intégrés.
- **Poids** : liste des pesées modifiable et supprimable, `Store.deleteBody`, doublons nettoyés, valeur aberrante à confirmer.
- **Séances** : modifier une séance passée (charges, reps, RIR, date, durée) ; historique complet, filtrable par mois et exercice. C'est le seul moyen de réparer les charges tronquées par B1 : signaler une fois, à la mise à jour, que des demi-kilos ont pu être perdus.
- **Durée** : temps entre la première et la dernière série validée. Brouillon de plus de 4 h : « reprendre ou terminer à l'heure de la dernière série ? ».
- **Dates** : semaines calculées en jours de calendrier (`setDate`), jamais en multiples de 864e5.
- **Sauvegarde** : `navigator.storage.persist()` au premier geste, état affiché dans Réglages. Rappel discret après 10 séances sans export. Export par la feuille de partage si `canShare` l'accepte, sinon téléchargement. Import validé en entier *avant* d'écrire, avec aperçu (« 84 séances, 31 pesées ») et retour arrière.
- **Écritures** : toute erreur IndexedDB s'affiche ; jamais de ✓ si l'écriture a échoué.
- **Mise à jour** : différée tant qu'une séance est ouverte. Illustrations dans un cache séparé qui survit aux versions.
- **Contenu versionné** : `CONTENT_VERSION` ajoute les nouveaux exercices et repères sans toucher aux champs modifiés par l'utilisateur. Prérequis de la phase 4.
- Records : rien la première fois ; charge pré-remplie à la substitution tirée de l'historique du nouvel exercice, sinon vide.

**Fini quand** `repro-audit.js` affiche 17/17 et que les 460 tests passent. Mettre `README.md` à jour, archiver les anciens `NEXT-PROMPT*.md` dans `docs/`.

### Phase 1 — v30 « Charpente »

- Découper `ui.js` : `ui/core.js` (rendu, feuilles, toasts), `ui/session.js`, `ui/program.js`, `ui/progress.js`, `ui/nutrition.js`, `ui/settings.js`, `ui/onboarding.js`. Un fichier, un registre d'actions. D'abord un déplacement pur, tests verts, puis seulement les changements.
- Rendu ciblé dans la séance : valider une série ne reconstruit que sa carte et ne ferme jamais le clavier.
- Base v3 : `food` et `energy` en un enregistrement par jour. Migration depuis v2 avec copie de secours.
- Navigation à 4 onglets. Progrès en trois segments : **Muscu** (volume, exercices, records, historique), **Corps** (poids lissé, mesures), **Objectifs**. L'énergie ne vit plus que dans Nutrition, avec une seule feuille de réglages.
- Accueil initial : jours par semaine (2 à 6), expérience et objectif choisissent parmi les 10 programmes. Sinon, retirer la question d'expérience.
- Zoom autorisé, cibles d'au moins 44 px.

### Phase 2 — v31 « Séance » : le cœur de la refonte

- **Chrono en bandeau**, non bloquant, au-dessus du bouton principal ; tap pour l'agrandir en cadran. Heure de fin en `Date.now()`, sauvegardée dans le brouillon : il survit à la veille, à la fermeture et au rechargement.
- **Vue « un exercice à la fois »** par défaut, liste complète en un geste. Une série = une ligne lisible à bout de bras, boutons − / + au pas du matériel, un seul gros bouton de validation. Actions rares dans un menu « … ».
- **Supersets guidés** : on relie deux exercices, l'app alterne A1 → B1 → repos. Proposer d'abord les paires antagonistes. Durée estimée recalculée.
- **Ajuster la série suivante** : si le RIR noté s'écarte d'au moins 2 de la cible, proposer une charge pour la suivante. Proposer, jamais imposer.
- **Exercice ajouté en cours de séance** et **séance libre**.
- **Gêne articulaire** : note de 0 à 3 par exercice, facultative. À partir de 2 deux fois de suite : montrer l'historique et proposer les substituts déjà connus. Aucun diagnostic.
- Budget mesuré à tenir : au plus 40 contrôles visibles, exercice courant sans défilement en 390 × 844.

### Phase 3 — v32 « Moteur »

- **Score de séance** : `charge × (1 + (reps + min(RIR, 3)) / 30)`. Plafonner le RIR, car [son estimation se dégrade loin de l'échec](https://dspace.uevora.pt/rdpc/bitstream/10174/39438/1/2025%20Russo%20et%20al.%20Factors%20influencing%20the%20accuracy%20of%20the%20repetition%20in%20reserve%20scale%20in%20resistance%20training%20%20a%20systematic%20review.pdf). Au-delà de 12 reps, afficher « peu fiable ». Cette formule corrigée du RIR est **notre choix** : aucune validation directe trouvée.
- **Progrès** = plus de charge dans la fourchette, *ou* plus de reps à charge égale, *ou* score en hausse. [Monter les reps et monter la charge donnent des gains comparables sur 8 semaines](https://pubmed.ncbi.nlm.nih.gov/36199287/) (43 participants).
- **Stagnation** : au moins 3 passages à la même charge, sur 14 jours ou plus, sans aucun de ces progrès. Exclure semaines de deload, reprises après plus de 14 jours, et les deux premières séances après une hausse de charge. Seuils à présenter comme des choix.
- **Poids du corps** : `loadMode` externe / corps / lesté / assisté. Progression en reps d'abord, lest ensuite.
- **Fourchettes de reps par bloc de programme**, plus par exercice. Séparer les exercices ambigus sans perdre leur historique.
- **Volume** : séries directes *et* fractionnées (secondaire = ½), une seule zone cohérente avec la page Principes, dépassement en ambre.
- **Records** : charge, reps à charge égale, 1RM estimé. Volt réservé à eux.
- **Bilan de bloc** toutes les 4 à 6 semaines : ce qui monte, ce qui stagne, volume par muscle, gêne, et *une* proposition à valider. Même principe que le bilan nutrition.

Tests obligatoires : 30×10 → 32×7 → 32×8 n'est pas une stagnation ; 32×7 quatre fois sur 15 jours en est une ; même charge, mêmes reps, RIR qui monte est un progrès ; tractions 6 → 8 → 10 est un progrès ; un drop set ne bloque pas la hausse.

### Phase 4 — v33 « Voir le geste » : repères visuels

Demande explicite de l'utilisateur : des repères *visuels*, notamment sur le placement des épaules.

- **Format** : calques SVG faits maison sur les illustrations Everkinetic existantes. Quatre signes seulement : flèche d'omoplate, arc d'angle, trajectoire de la charge, muscle cible teinté. Trois repères au plus par exercice.
- **« Correct / faute fréquente »** côte à côte, la faute en trait pointillé, jamais en rouge. En apprentissage moteur, des travaux attribués à Andrieux et Proteau trouvent qu'observer en alternance un modèle expert et un novice aide plus que l'un des deux seul. **Référence à retrouver et à ouvrir avant de la citer** ; et ce n'est qu'un indice transposé, pas une preuve en musculation.
- **Données** : `cues: [{ id, type, texte, calque, pose }]` dans un fichier `js/cues.js`, livré par `CONTENT_VERSION`.
- **Consigne** : par défaut, tournée vers l'effet (« pousse le sol »). Un [effet immédiat sur la force](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8622562/) existe (SMD 0,34), mais le gain à long terme n'est pas établi. Sur les isolations, option « sens le muscle » : [un seul essai de 30 débutants](https://pubmed.ncbi.nlm.nih.gov/29533715/) la favorise pour le volume musculaire. L'écrire ainsi.
- **Commencer par 3 exercices** : développé haltères, élévation latérale, tirage vertical. **Montrer à l'utilisateur et attendre son avis avant d'en faire d'autres.** Ensuite, ses exercices réellement utilisés.
- **À vérifier avant d'écrire** : l'angle bras-buste au développé et la rotation de l'épaule en élévation latérale. La recherche faite pour ce prompt ne les tranche pas.

### Phase 5 — v34 « Nutrition »

- **Scan sur iPhone** : `zxing-wasm` embarqué (MIT, lecteur de 959 Ko, 416 Ko compressé), chargé au premier scan puis gardé hors ligne. Safari n'a [pas de lecteur natif utilisable](https://caniuse.com/mdn-api_barcodedetector). Vérifier sur iPhone réel avant d'annoncer la fonction.
- **Vraies recettes** : ingrédients modifiables, poids cuit, nombre de parts, duplication. L'utilisateur cuisine : c'est prioritaire sur le reste de la phase.
- **« Il me reste 45 g de protéines »** : 3 propositions tirées de *ses* aliments et recettes, avec la quantité.
- **Journée type** : enregistrer et recopier une journée entière.
- **Photo, sans API** : bouton qui copie une consigne pour l'assistant IA de son choix, puis « Coller la réponse » dans la saisie express. Prévenir que la photo part chez ce tiers, et que ces estimations sont [en moyenne trop basses d'environ un tiers](https://sciencedaily.com/releases/2026/07/260726015237.htm) dans un test de quatre apps. Toujours modifiable avant enregistrement.
- Jour partiellement noté : exclu du calcul de maintenance (règle déjà en place, à garder testée).

### Phase 6 — v35 « Recul »

- Rapport mensuel en une page : régularité, progrès, volume, poids lissé, records. Partageable en image.
- Calendrier annuel des séances, tap pour ouvrir.
- Photos de progression facultatives, stockées localement, hors export JSON par défaut (poids et intimité), avec suppression simple.
- Export CSV des séances et du journal.
- Passe finale : animations, clair/sombre, mouvement réduit, VoiceOver, vrai iPhone.

## 5. Écarté, et pourquoi

| Idée | Raison |
|---|---|
| Photos de `free-exercise-db` | JSON libre, mais le [README](https://github.com/yuhonas/free-exercise-db) dit de **ne pas supposer que les images sont dans le domaine public**. Ses *textes* restent utilisables. *L'assistant avait dit le contraire : c'était une erreur.* |
| Images `wger` | Licences au cas par cas, styles disparates ; l'app a déjà 536 dessins cohérents |
| ExerciseDB, MuscleWiki, 3D sous licence | Payant, réseau, ou droits flous |
| Correction de posture par caméra | [Erreur d'angle d'environ 15° au squat](https://preprints.jmir.org/preprint/102399/submitted) : trop pour juger un geste. Le compteur de reps reste au « Labo » |
| Volume piloté par la congestion et les courbatures (façon RP) | [Signal subjectif](https://dr-muscle.com/rp-hypertrophy-app-beginners/), critiqué par des concurrents ; ajoute des questions à chaque séance |
| Reconnaissance photo intégrée | API payante ou modèle lourd, pour une estimation biaisée |
| Social, classements, badges | Hors promesse ; contraire à la règle 7 |
| Suivi de l'eau, du sommeil, cycle de glucides | Saisie en plus sans décision qui change |
| React, Vite, TypeScript | Coût de réécriture, aucun problème mesuré qu'ils résolvent |

## 6. Méthode et livraison

- **Tests** : chaque défaut corrigé garde son contrôle. Ajouter un `e2e-saisie.js` qui *tape au clavier* (virgule, champ vide, faute de frappe). Lancer les suites en parallèle. Si un sélecteur change, adapter le test ; ne jamais affaiblir ce qu'il vérifie.
- **Migrations** : jeu de données v28 réaliste (40 séances, brouillon ouvert, exercices modifiés, journal alimentaire) dans `tools/fixtures/`.
- **Version** : incrémenter `CACHE` (`sw.js`) et `APP_VERSION` (`js/app.js`) ; nouveaux fichiers dans `ASSETS` et `index.html`.
- **Branches** : développer sur `claude/relaxed-thompson-x9bufy`, puis avance rapide de `claude/document-review-application-6zxa5n` (GitHub Pages). Pas de PR sans demande.
- **Fin de phase** : captures avant/après, ce qui est vérifié et ce qui ne l'est pas, puis demander à l'utilisateur d'essayer sur son iPhone.
- **Limite d'usage proche** : s'arrêter sur un état vert, écrire `REFONTE-ETAT.md`, commiter, pousser. Aucune facturation supplémentaire.

**À vérifier sur iPhone réel dès la v29** : accord de `persist()` ([WebKit](https://webkit.org/?p=14403) dit l'accorder selon des critères, dont l'installation sur l'écran d'accueil), export depuis l'app installée, chrono après veille.

## 7. Sources et leur poids

Lues en extraits de recherche, **pas en texte intégral** (les sites étaient bloqués par le réseau de la session). Vaut aussi pour les liens d'études des phases 3 à 5 : ouvrir chaque source avant de la citer dans l'app.

- Supersets : [méta-analyse Zhang 2025](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12011898/), hypertrophie équivalente (SMD −0,05) pour moins de temps ; les paires antagonistes préservent mieux le volume. Un essai récent trouve un léger coût en force sur les polyarticulaires.
- Autorégulation : [méta-analyse Hickmott 2022](https://pubmed.ncbi.nlm.nih.gov/35038063/), pas d'avantage net sur la force. L'ajustement de charge en séance est donc un confort, pas une promesse de gains.
- 1RM estimé : [prépublication 2026](https://arxiv.org/pdf/2603.17495v1.pdf), Epley se dégrade au-delà d'environ 10 reps. Non relue par des pairs.
- Dépense adaptative et jours partiels : [MacroFactor](https://help.macrofactorapp.com/en/articles/241-what-is-partial-logging), source commerciale.
- Progression automatique : [Alpha Progression](https://alphaprogression.com/en/blog/alpha-progression-guide), source commerciale.
- **Trou connu** : aucun retour d'utilisateur indépendant trouvé sur Hevy, Strong, RP ou Welmi. Les comparatifs viennent surtout d'éditeurs concurrents. Les priorités ci-dessus reposent sur l'audit de *cette* app, pas sur une demande de marché.
