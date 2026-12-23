# Audit du design (v28) et directions artistiques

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
| Le chiffre utile est petit | Charge en 21 px dans une grille de 5 colonnes ; le titre de la séance est plus gros | En séance, on lit d'abord ce qu'on sait déjà |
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

## Suite : direction artistique demandée à ChatGPT

Les quatre pistes de ce document ont été refusées (« trop », puis « beaucoup trop simple »).
Le récapitulatif, les planches et le prompt envoyés à ChatGPT sont dans `recap/`.
La fiche qu'il rendra remplacera la charte « Cadran » dans `NEXT-PROMPT-REFONTE.md`.

## Direction épurée (refusée le 22 décembre : « beaucoup trop simple »)

Maquette : `proto/epure/index.html`.

**Principe : une seule ligne.** Elle est anneau pendant l'effort, minuteur pendant le
repos, et se déroule pour devenir la courbe de progression. Tout le reste se tait.

- Une couleur d'accent au choix (corail, bleu, vert, encre), en clair et en sombre.
- Une police, Figtree (20 Ko, licence libre). Rien sous 13 px dans l'appli.
- Ni cadre, ni carte, ni capitales. L'espace sépare les blocs.
- En séance, un seul chiffre géant et une règle graduée à faire glisser, qui sert à la
  charge puis aux répétitions. Les onglets disparaissent.
- Animations : anneau qui se redécoupe, chiffres qui roulent, halo qui respire au repos,
  aliment qui vole jusqu'à l'anneau, courbe qui se déroule, rayons fins au record.

Vérifié dans Chromium (360 × 640, 390 × 844, 1000 × 820, clair, sombre, animations
réduites) : aucune erreur, cibles d'au moins 44 px, textes à 4,5:1 au minimum, animation
arrêtée au repos, calcul sous 4 ms par image au 95e centile avec un processeur bridé
4 fois. **Pas testé sur un vrai iPhone.**

À trancher à la mise en œuvre : une séance montre un exercice à la fois. La vue d'ensemble
(ordre des exercices, supersets, notes) doit vivre ailleurs, sans doute dans la feuille du bas.

## Trois directions écartées (22 décembre)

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

### Ma recommandation d'alors : Fonte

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

### Vérifié, et pas vérifié

- Testé dans Chromium à 360 × 640, 390 × 844 et 1000 × 820, avec et sans réduction des
  animations : aucune erreur, aucun débordement, cibles d'au moins 44 px.
- Calcul par image, processeur bridé 4 fois : moins de 9 ms au 95e centile dans les trois,
  hors travail de la carte graphique.
- Poids et Fonte arrêtent toute animation au repos. Scène tourne en continu.
- **Pas testé sur un vrai iPhone** : fluidité, batterie et lisibilité en salle restent à
  juger sur le téléphone. C'est le point le plus incertain pour Scène.
- Maquettes seulement : rien n'est branché sur les données de l'appli.
