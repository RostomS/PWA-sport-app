# Audit du design (v28) et trois directions

Date : 22 décembre 2026. Maquettes interactives : `proto/da/index.html`
(en ligne : https://rostoms.github.io/PWA-sport-app/proto/da/).

## Verdict

L'interface est propre et disciplinée, mais elle pourrait habiller une banque ou un
agenda. Rien, dans sa forme ni dans son mouvement, ne vient de la musculation. C'est la
cause du manque de modernité ressenti : changer les couleurs ne le réglerait pas.

## Constats

Mesures faites sur `css/app.css` et sur des captures à 390 × 844, clair et sombre,
avec 22 séances et une journée de repas.

| Constat | Mesure | Conséquence |
|---|---|---|
| Un seul gabarit | Accueil, séance, progrès et repas sont des piles de cartes bordées | Aucun écran n'a sa propre silhouette, on ne sait pas où regarder |
| Le chiffre utile est petit | Charge à environ 16 px dans une grille de 4 colonnes ; titre de séance bien plus gros | En séance, on lit d'abord ce qu'on sait déjà |
| Trop de tailles de texte | 32 tailles en px ; 36 déclarations sur 131 sous 12 px, jusqu'à 7,5 px | Hiérarchie floue, étiquettes difficiles à lire en mouvement |
| Tics graphiques | 31 blocs en capitales, 56 réglages d'espacement, chasse fixe partout | Le style « instrument » tourne à la formule |
| Mouvement monotone | 33 animations, dont 24 fondus, glissements ou zooms | Le mouvement décore, il ne dit rien de la charge ni de l'effort |
| Muscles schématiques | Silhouette en rectangles arrondis, presque vide en début de semaine | L'écran le plus visuel est le moins parlant |
| Écran de séance surchargé | 151 commandes, 68 sous 44 px, 4,7 hauteurs d'écran | Problème de structure : une nouvelle peau ne le corrige pas |

Crème, vermillon et chasse fixe forment aussi une combinaison très répandue. C'est un
jugement, pas une mesure.

## À garder

- Un tap n'attend jamais une animation.
- Les textes courants sont contrastés : 4,8:1 au minimum sur le fond papier.
- Le minuteur plein écran, avec une seule information.
- Le respect du réglage « Réduire les animations ».

## Les trois directions

Règle commune : **une donnée pilote le mouvement**. Même parcours et mêmes données
d'exemple dans les trois.

| | Poids | Scène | Fonte |
|---|---|---|---|
| Idée | La lettre s'épaissit avec la charge | Le chiffre est un projecteur | Tout est un disque qui tombe, roule ou s'empile |
| Repos | La couleur monte comme un niveau | Une lampe traverse la scène | Un disque descend une rampe |
| Record | Mur de texte qui ondule | Tous les faisceaux se croisent | Un disque d'or écrase la pile |
| Repas | Trois colonnes qui se remplissent | Trois lumières qui se mélangent | Trois tubes de disques |
| Force | Lisibilité, légèreté | Spectaculaire, univers live | S'étend à toute l'appli, sobre au repos |
| Faiblesse | Fatigante sur les écrans denses | Sombre obligatoire, calcul continu | Peut faire jeu si on en abuse |

## Recommandation : Fonte

L'appli compte 162 actions, et la plupart se trouvent dans des écrans denses : recherche
d'aliment, recettes, réglages, programme. Fonte garde un fond blanc et un texte neutre,
donc ces écrans restent faisables ; les disques n'apparaissent que là où ils portent une
quantité.

Ce qui ferait changer d'avis :

- **La lumière de ta salle.** Sombre le soir : Scène prend l'avantage. Claire : elle perd.
- **L'usage.** Si seule la séance compte et que les repas deviennent secondaires, Poids est
  la plus efficace.

Objection sérieuse à Fonte : l'entraînement se fait surtout aux haltères et à la poulie,
pas à la barre. Le disque y est une image de la charge, pas le matériel réel.

Écarté : mélanger les trois. Chacune a sa physique ; ensemble, elles redeviennent de la
décoration.

## Vérifié, et pas vérifié

- Testé dans Chromium à 360 × 640, 390 × 844 et 1000 × 820, avec et sans réduction des
  animations : aucune erreur, aucun débordement, cibles d'au moins 44 px.
- Calcul par image, processeur bridé 4 fois : moins de 9 ms au 95e centile dans les trois,
  hors travail de la carte graphique.
- Poids et Fonte arrêtent toute animation au repos. Scène tourne en continu.
- **Pas testé sur un vrai iPhone** : fluidité, batterie et lisibilité en salle restent à
  juger sur le téléphone. C'est le point le plus incertain pour Scène.
- Maquettes seulement : rien n'est branché sur les données de l'appli.
