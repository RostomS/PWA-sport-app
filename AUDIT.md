# AUDIT — Chronographe v28 (décembre 2026)

> Remplace l'audit du v15 (toujours dans l'historique git, commit `2a59cee` et antérieurs).
> Il alimente [`NEXT-PROMPT-REFONTE.md`](NEXT-PROMPT-REFONTE.md), qui dit quoi faire.
> Les défauts B1 à B16 se rejouent : `python3 -m http.server 8765 &` puis `node tools/repro-audit.js` → **0 corrigé sur 17 au v28**.

## 1. Verdict

L'app est riche, rapide et bien sourcée. Son problème n'est pas le manque de fonctions : **elle se trompe en silence sur les données dont tout le reste dépend**. Une virgule tapée sur un clavier français fausse la charge, donc le 1RM estimé, donc la stagnation, donc le deload, donc le conseil affiché. Empiler des fonctions par-dessus rendrait l'app plus convaincante sans la rendre plus juste.

D'où l'ordre de la refonte : fiabilité, puis structure, puis séance, puis moteur de progression, puis visuels et nutrition.

**Les 460 tests existants passent tous, et aucun ne voit ces défauts.** Ils injectent des nombres propres (`22.5`) et vérifient que le code fait ce qu'il fait, pas ce qu'un utilisateur attend.

## 2. Défauts reproduits

| # | Constat (mesuré) | Conséquence | Gravité |
|---|---|---|---|
| B8 | Supprimer toutes les séances du programme actif → l'app ne démarre plus | Données et export inaccessibles | Bloquant, rare |
| B1 | « 22,5 » est enregistré **22** ; pas « 2,5 » → 1 ; disques « 1,25 » → 1 et 25 | Charges, poids, mesures, aliments, objectifs faux | Haute, quotidienne |
| B2 | Le champ affiche 10 reps, ✓ enregistre **8** (minimum de la fourchette) | Historique et progression faux | Haute, quotidienne |
| B9 | 55 kg pour 1,78 m (IMC 17,4), cible 50 kg → **déficit de 454 kcal/j prescrit**, aucun avertissement | Risque de santé | Haute |
| B4 | Tractions 6 → 8 → 10 reps : « stagnation » **et** deload proposé, plus « Monte à 1 kg » | Conseil inverse de la réalité | Haute |
| B3 | 30×10 → 32×7, hausse que l'app a elle-même prescrite : « stagnation, ajoute une série » | La double progression se contredit | Haute |
| B5 | `ezBarTriceps`, marqué « à éviter » pour le coude, est dans « Upper B » (ULL 4 j) | Contredit ta contrainte de santé | Haute |
| B7 | Pesée importée deux fois : 1 en mémoire, 2 après rechargement ; aucune fonction pour supprimer une pesée | Tendance et cible calorique faussées | Haute |
| B16 | `navigator.storage.persist()` jamais appelé, aucun rappel de sauvegarde | Historique perdable | Haute |
| B6 | Séance reprise le lendemain : **1 440 min**, ≈ 9 600 kcal | Dépense absurde | Moyenne |
| B14 | Les exercices de base ne sont semés qu'à la première installation | **Bloque la livraison des repères visuels** aux installations existantes | Moyenne, structurante |
| B11 | Un drop set ajouté annule la hausse de charge méritée | Progression freinée | Moyenne |
| B12 | Remplacer un développé haltères par une machine recopie 34 kg | Charge sans rapport avec l'appareil | Moyenne |
| B15 | Après le changement d'heure, 5 semaines entraînées → **1** comptée | Régularité et objectifs faux | Moyenne, 2×/an |
| B13 | Pesée de 784 kg acceptée | Une faute de frappe suffit | Moyenne |
| B10 | Première fois sur un exercice : deux « records » | Le record perd son sens | Basse |

## 3. Défauts lus dans le code, non reproduits

- **Chrono de repos** : plein écran (390 × 844, mesuré), il empêche de saisir reps et RIR pendant le repos, le moment où on le fait. Il s'appuie sur `performance.now()`, qui [ne compte pas pendant la veille sur les plateformes Apple](https://bugs.webkit.org/show_bug.cgi?id=225610) selon un rapport WebKit, et n'est pas sauvegardé.
- **Mise à jour en pleine séance** : `controllerchange` recharge la page sans vérifier si une séance est en cours. Changer de version efface aussi le cache des illustrations.
- **Rappels** : programmés par `setTimeout`, donc muets dès que l'app est fermée. *Je soupçonnais aussi `new Notification()` d'être inutilisable sur iOS : c'est faux pour une app installée sur l'écran d'accueil ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/notification/Notification)).*
- **Import** : aucune validation ni retour arrière ; un fichier incomplet laisse une base à moitié écrite.
- **Volume hebdo** : seul le muscle principal compte, alors que la page « Principes » de l'app défend le comptage fractionné. Écart réel sur PPL 6 j : biceps 10 séries directes, 20 fractionnées ; fessiers 3 contre 11,5.
- **Zones de volume** : l'écran annonce « 12–24 » puis « 12–18 », et colore le dépassement en rouge, ce que la charte interdit.
- **`food` et `energy`** : un seul objet réécrit à chaque saisie, qui grossit sans limite.
- **« Expérience »** demandée à l'accueil, jamais utilisée. L'accueil propose 4 ou 6 jours alors qu'il existe 10 programmes de 2 à 6 jours.
- **Exercices ambigus** (« Squat gobelet ou back squat », « Dips ou pushdown ») : une seule courbe pour deux charges incomparables.

## 4. Structure et ergonomie

| Mesure | Valeur | Lecture |
|---|---|---|
| Écran séance | 151 contrôles, 4,7 écrans de haut | Trop pour une main, entre deux séries |
| Boutons sous 44 px | 68 sur l'écran séance | Cibles difficiles avec les mains moites |
| Barre d'onglets | 6 onglets de 63 px | « Volume » et « Réglages » n'ont pas le poids d'un onglet |
| Page Progrès | 5,5 écrans | Fourre-tout : objectifs, corps, énergie, outils, historique |
| `ui.js` | 3 063 lignes, 144 fonctions, 162 actions | Moitié du JS ; toute évolution passe par lui |
| Rendu avec 700 séances | Progrès 15 ms, autres 2 ms | **La vitesse ne justifie aucun framework** (mesuré ici, pas sur iPhone) |

**Doublons nés de l'empilement des versions.** Le poids est montré brut dans Progrès et lissé dans Nutrition, avec deux tendances différentes. L'énergie se règle dans deux feuilles différentes. « Saisir mes apports » affirme encore « Pas de base d'aliments » alors que CIQUAL est intégrée. Le profil promet « bientôt » un calcul des calories livré depuis six versions.

**Manques réels, vérifiés dans l'inventaire des actions :**
- modifier une séance passée (seule la suppression existe) ;
- voir au-delà des 12 dernières séances et des 8 derniers records ;
- ajouter un exercice en cours de séance, ou faire une séance libre ;
- guider un superset : le bouton raccourcit seulement le repos ;
- signaler une douleur, alors que le coude est la contrainte n° 1.

## 5. À préserver

Fonctionnement hors ligne sans compte ; substitutions coude ; sources et niveaux de preuve affichés ; bilan hebdomadaire que l'utilisateur valide ; modes « protéines d'abord » et « pause » ; régularité sans culpabilisation ; identité « Cadran » ; mouvement réduit respecté.

## 6. Limites de cet audit

- **Rien n'a été testé sur un vrai iPhone ni dans WebKit** : Chromium en 390 × 844 seulement.
- JS lu en entier, sauf les textes de `science.js`. `css/app.css`, `DESIGN.md`, les suites de tests et `proto/coach-silencieux.html` n'ont été que parcourus.
- Les charges déjà tronquées par B1 sont **irrécupérables automatiquement** : rien ne distingue un vrai 22 d'un 22,5 coupé.
- Études citées dans le prompt : six vérifiées à la source, les autres lues en extraits. Le §8 du prompt dit lesquelles.
