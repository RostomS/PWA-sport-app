# Chronographe : récapitulatif complet de l'appli et de son design

Version 28, décembre 2026. À lire avec les planches 1 à 6 (captures réelles, données d'exemple).

## 1. L'appli en bref

- **Quoi** : une appli iPhone de musculation et de nutrition, en français, tutoiement.
- **Pour qui** : une seule personne, pratiquant régulier, qui s'entraîne en salle surtout aux haltères et à la poulie, suit ses charges, son poids et ses macros, et veut comprendre le pourquoi de ce qu'il fait.
- **Forme** : appli web installée sur l'écran d'accueil (PWA). Pas de compte, pas de serveur, tout reste sur le téléphone, fonctionne hors ligne.
- **Ton** : précis, honnête, jamais culpabilisant. Chaque conseil affiche ses sources et ses limites. Pas de badges, pas de classement, pas de série à ne pas briser.
- **Où on s'en sert** : debout, à une main, entre deux séries, souvent en sueur, téléphone tenu à bout de bras ou posé sur un banc. Et au calme, à table ou le soir, pour les repas et le bilan.

## 2. Structure actuelle

Six onglets en bas : Aujourd'hui, Programme, Volume, Progrès, Nutrition, Réglages. Presque tout le détail s'ouvre dans des feuilles qui montent du bas.

**Structure prévue** : quatre onglets, Aujourd'hui, Programme, Progrès, Nutrition. Volume rejoint Progrès, Réglages passe derrière une icône en haut. La nouvelle direction artistique doit partir de cette structure à quatre onglets.

## 3. Écran par écran

### Première ouverture (planche 5)
Quelques questions : objectif (prise de masse, recomposition, sèche), expérience, nombre de jours, poids, taille, charges disponibles, jours d'entraînement.

### Aujourd'hui (planche 1)
- Grande carte de la séance du jour : nom (« Push A »), muscles, durée, cardio, nombre d'exercices, avancement de la semaine, bouton « Démarrer ».
- Séances suivantes, avec possibilité d'en changer.
- Deux objectifs en cours au maximum, avec leur avancement.
- Résumé nutrition : calories et protéines du jour.
- Régularité des quatre dernières semaines.
- Parfois un bandeau : semaine plus légère proposée, fatigue, bilan à faire.

### Démarrer (planche 1)
Choix du temps disponible : 60, 40 ou 25 minutes. L'appli raccourcit la séance en gardant l'essentiel.

### Séance en cours (planche 1) : l'écran le plus important
- En haut : temps écoulé et séries faites sur le total. « Pourquoi cet ordre ? » déplie l'explication.
- Pour chaque exercice (en général 6) : dessin du mouvement, nom, muscle, matériel, cible (« 4 × 8 à 10 »), rappel de la dernière fois, conseil de charge.
- Pour chaque série (2 à 4) : charge en kg, répétitions, RIR (répétitions gardées en réserve), bouton de validation. Une série peut être normale, échauffement, dégressive, à l'échec ou « max de répétitions ».
- Actions par exercice : monter ou descendre, ajouter ou retirer une série, échauffement calculé, disques à charger, superset, note, « machine prise » (remplacement).
- À la fin : cardio (durée, vitesse, pente), puis « Terminer la séance ».
- **Prévu** : un exercice à la fois par défaut, liste complète en un geste, minuteur qui ne bloque plus l'écran.

### Repos (planche 1)
Minuteur plein écran lancé à chaque série validée. Temps restant, « +30 s », « Passer ». Un record battu s'affiche ici.

### Fiche d'un exercice (planche 1)
Dessin animé en deux positions, muscles, pourquoi le mouvement fonctionne, où la tension est maximale, niveau de preuve, consignes. **Prévu** : repères visuels sur le dessin (placement des épaules, trajectoire, angle).

### Fin de séance (planche 2)
Récapitulatif : volume soulevé, durée, séries, records battus, muscles touchés, note libre. Puis ressenti facultatif : énergie, sommeil.

### Programme (planche 2)
Trois vues : **Mon programme** (10 programmes de 2 à 6 jours, chacun avec « Le pourquoi » : pour qui, limites, sources), **Séances** (aperçu et lancement), **Exercices** (51 de base, recherche, création). On peut créer et modifier ses propres programmes.

### Volume, bientôt dans Progrès (planche 3)
Silhouette face et dos colorée selon le nombre de séries de la semaine, puis dix muscles avec leur jauge et une zone cible.

### Progrès (planche 3)
- Régularité sur quatre semaines.
- Objectifs de cinq types : performance, régularité, volume, poids, tour de taille. Chacun a un cadran d'avancement et une échéance.
- Corps : poids, tendance, IMC sur une règle graduée, projection vers le poids visé, mensurations.
- Par exercice : courbe de force estimée (1RM) et historique séance par séance.
- Calculateur de 1RM, records, dernières séances.

### Nutrition (planche 4)
- Anneau des calories du jour, avec le reste à manger, et trois macros : protéines, glucides, lipides. Fibres.
- Quatre repas. Ajout par recherche (3 175 aliments), code-barres, ajout rapide, saisie en texte libre (« 200 g de riz, 2 œufs »), favoris, recettes, « comme hier ».
- Choix de la quantité avec aperçu en direct des calories et macros.
- Dépense du jour en quatre parts : repos, digestion, pas, séances. Déficit ou surplus du jour et de la semaine.
- Poids tendance : points des pesées et courbe lissée.
- Plan : objectif, rythme, répartition des macros, date estimée. Bilan hebdomadaire que l'utilisateur valide.
- Trois modes : complet, protéines d'abord, pause.

### Réglages (planche 5)
Thème, profil, son, pas de charge par matériel, disques, temps de repos, rappels, sauvegarde et import, crédits, import Apple Santé, version.

## 4. Les données à mettre en scène

| Donnée | Exemple | Fréquence |
|---|---|---|
| Charge et répétitions d'une série | 32 kg × 10, RIR 2 | 15 à 20 fois par séance |
| Temps de repos | 2:29 | Autant |
| Avancement de la séance | 7 séries sur 18 | En continu |
| Record | 34 kg, ancien 32 | Rare, doit rester un événement |
| Volume par muscle | Dos 16 séries, zone visée 12 à 20 | Hebdomadaire |
| Force estimée | 33 à 43 kg en huit semaines | Hebdomadaire |
| Calories et macros | 1 021 sur 2 600 kcal ; 80 sur 149 g de protéines | 3 à 6 fois par jour |
| Dépense et déficit | 1 854 kcal dépensées, −832 | Quotidien |
| Poids | 78,4 kg, tendance −0,25 kg par semaine | Quotidien ou presque |
| Régularité | 21 séances en quatre semaines | Hebdomadaire |

## 5. Le design actuel, « Cadran »

- **Idée** : un instrument de mesure, inspiré du chronographe.
- **Couleurs, clair** : papier #EFEBE4, carte #FAF8F4, encre #131210. **Sombre** : #0B0B0C.
- **Accents** : vermillon #F2451C (ce qui est en cours), jaune-vert #C8F031 (records seulement), ambre #E9A21A (avertissement).
- **Typographie** : polices du téléphone. Titres en capitales grasses, chiffres et étiquettes en chasse fixe, petites étiquettes en capitales espacées.
- **Formes** : cartes bordées, rayons de 18, 12 et 8 px, filets fins, cadrans à 60 graduations.
- **Images** : dessins au trait gris des exercices (libres de droits, à créditer). Aucune photo.
- **Mouvement** : fondus, glissements, zooms légers, aiguille, tampon à la validation, chiffres qui défilent.

**Ce qui marche** : contraste, rapidité, minuteur plein écran, couleur de record réservée, mode sombre soigné.

**Ce qui ne marche pas** :
- tous les écrans se ressemblent : une pile de cartes bordées ;
- beaucoup de très petits textes (jusqu'à 7,5 px) et 32 tailles différentes ;
- la charge, donnée la plus utile en séance, n'est affichée qu'en 21 px ;
- les animations se ressemblent et ne disent rien de l'effort ;
- la silhouette des muscles est faite de rectangles arrondis ;
- l'écran de séance contient 151 commandes sur presque cinq hauteurs d'écran ;
- l'ensemble pourrait être celui d'une banque : rien n'évoque la musculation.

## 6. Ce qui a déjà été refusé (planche 6)

| Piste | Idée | Réaction |
|---|---|---|
| Poids | Affiche en aplats de couleur, chiffres géants qui épaississent avec la charge | « Ça fait trop » |
| Scène | Fond noir, chiffres traversés par des projecteurs colorés | « Ça fait trop » |
| Fonte | Disques de musculation colorés qui tombent, roulent et s'empilent | « Ça fait trop » |
| Épuré | Fond blanc, une couleur, un anneau qui devient minuteur puis courbe | « Beaucoup trop simple » |

La bonne réponse se trouve entre les deux.

## 7. Contraintes à respecter

- iPhone en portrait, 390 × 844 px de référence, 360 px de large au minimum.
- Réalisable en HTML, CSS, JavaScript, SVG ou canvas, sans outil payant ni bibliothèque lourde.
- Polices, icônes et images libres de droits, embarquées pour fonctionner hors ligne.
- Thème clair et thème sombre.
- Texte d'au moins 13 px, contraste d'au moins 4,5:1, zones tactiles d'au moins 44 px.
- Une animation ne retarde jamais un appui. Une version calme existe pour « Réduire les animations ».
- Français, virgule décimale (« 22,5 kg »).
- Aucune fonction à inventer : la direction artistique habille et réorganise l'existant.
