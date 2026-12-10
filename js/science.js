/* science.js — le « pourquoi » : muscles, mécanismes, place dans la séance, niveau de preuve.
   Contenu statique lu à l'affichage (pas stocké en base) : il se met à jour avec l'app sans toucher aux données.
   Niveaux de preuve :
     solide : plusieurs essais / méta-analyses concordants mesurant la croissance musculaire
     modéré : 1 à 3 essais mesurant la croissance (IRM, échographie), petits échantillons
     faible : électromyographie (EMG), biomécanique ou consensus de terrain. L'EMG mesure une activation,
              pas une croissance : elle ne prédit pas de façon validée l'hypertrophie (Vigotsky 2018/2022). */
(function () {
  const REFS = {
    nunes2021: ['Nunes et al. 2021, Eur J Sport Sci', 'Ordre des exercices : l’exercice fait en premier progresse plus en force ; pas de différence nette de croissance musculaire.', 'https://pubmed.ncbi.nlm.nih.gov/32077380/'],
    schoenfeld2017vol: ['Schoenfeld, Ogborn & Krieger 2017, J Sports Sci', 'Relation dose-réponse : plus de séries hebdomadaires → plus de croissance, avec des rendements décroissants.', 'https://pubmed.ncbi.nlm.nih.gov/27433992/'],
    schoenfeld2016freq: ['Schoenfeld et al. 2016, Sports Med', '2 fois/semaine par muscle > 1 fois, d’après 10 études (analyse ancienne).', 'https://pubmed.ncbi.nlm.nih.gov/27102172/'],
    schoenfeld2019freq: ['Schoenfeld, Grgic & Krieger 2019, J Sports Sci', '25 études : à volume égal, la fréquence ne change pas significativement la croissance.', 'https://pubmed.ncbi.nlm.nih.gov/30558493/'],
    pelland2024: ['Pelland et al. 2026, Sports Med (prépublié en 2024)', 'Méta-régressions (35 études pour l’hypertrophie) : plus de séries hebdomadaires → plus de muscle et de force, rendements décroissants plus marqués pour la force ; seule la force réagit nettement à la fréquence.', 'https://link.springer.com/10.1007/s40279-026-02432-5'],
    remmert2025: ['Remmert, Pelland et al. 2025, prépublication SportRxiv', 'Par séance : au-delà d’environ 11 séries « fractionnelles » pour un muscle (les séries indirectes comptent pour ½), plus de gain détectable sur la croissance. Non relue par les pairs.', 'https://fau.edu/newsdesk/articles/build-muscle-gain-strength-study.php'],
    refalo2024: ['Refalo et al. 2024, J Sports Sci', 'Pratiquants entraînés, 8 semaines : s’arrêter à 1–2 répétitions en réserve donne la même croissance des quadriceps que l’échec, avec moins de fatigue.', 'https://pubmed.ncbi.nlm.nih.gov/38393985/'],
    longlen2025: ['Méta-analyse 2025, Université d’Ulster', 'Partielles en position longue vs courte : plus de croissance en position longue (ES ≈ 0,28), en global comme en distal.', 'https://pure.ulster.ac.uk/en/publications/muscle-hypertrophy-from-partial-repetition-at-long-vs-short-muscl/'],
    coleman2024: ['Coleman et al. 2024, PeerJ', 'Une semaine d’arrêt à mi-programme (39 pratiquants) : pas plus de muscle, un peu moins de force aux jambes que l’entraînement continu.', 'https://pubmed.ncbi.nlm.nih.gov/38274324/'],
    bell2023: ['Bell et al. 2023, Sports Med Open', 'Consensus Delphi d’entraîneurs : le deload sert à gérer la fatigue ; il repose sur l’expérience plus que sur des essais.', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10511399/'],
    ramoscampo2024: ['Ramos-Campo et al. 2024, J Strength Cond Res', 'Full body vs split : mêmes gains de force et de muscle à volume égal (14 études). Choix de préférence.', 'https://pubmed.ncbi.nlm.nih.gov/38595233/'],
    robinson2024: ['Robinson et al. 2024, Sports Med', 'S’arrêter plus près de l’échec augmente la croissance ; la force progresse de façon similaire sur une large plage de RIR.', 'https://rke.abertay.ac.uk/en/publications/exploring-the-dose-response-relationship-between-estimated-resist/'],
    singer2024: ['Singer et al. 2024, Front Sports Act Living', 'Repos > 60 s : petit avantage pour la croissance ; au-delà de 90 s, pas de différence nette.', 'https://pubmed.ncbi.nlm.nih.gov/39205815/'],
    schoenfeld2016rest: ['Schoenfeld et al. 2016, J Strength Cond Res', '3 min de repos > 1 min pour la force et le muscle chez des pratiquants entraînés (21 sujets).', 'https://pubmed.ncbi.nlm.nih.gov/26605807/'],
    iversen2021: ['Iversen et al. 2021, Sports Med', 'Programmes courts : polyarticulaires, ≥ 4 séries/semaine par muscle, supersets pour gagner du temps.', 'https://pubmed.ncbi.nlm.nih.gov/34125411/'],
    zhang2025: ['Zhang et al. 2025, Sports Med', 'Supersets : croissance similaire aux séries classiques (19 études), séances plus courtes ; les paires antagonistes gardent le volume.', 'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12011898/'],
    wolf2023: ['Wolf et al. 2023, Int J Strength Cond', 'Amplitude complète ≥ partielle ; les partielles en position étirée semblent au moins équivalentes (signal faible).', 'https://doaj.org/article/99e86b317bec40f5abc2f0008358737e'],
    vigotsky2018: ['Vigotsky et al. 2018, Front Physiol', 'L’amplitude EMG ne permet pas de conclure à une meilleure croissance.', 'https://pubmed.ncbi.nlm.nih.gov/29354060/'],
    maeo2023tri: ['Maeo et al. 2023, Eur J Sport Sci', 'Extension triceps bras au-dessus de la tête : plus de croissance que bras le long du corps, surtout le long chef.', 'https://pubmed.ncbi.nlm.nih.gov/35819335/'],
    maeo2021ham: ['Maeo et al. 2021, Med Sci Sports Exerc', 'Leg curl assis (ischios étirés) : ~+14 % de volume vs ~+9 % allongé, en 12 semaines.', 'https://pubmed.ncbi.nlm.nih.gov/33009197/'],
    bourne2017: ['Bourne et al. 2017, Br J Sports Med', 'Un exercice d’extension de hanche fait plus grossir le long chef du biceps fémoral qu’un exercice de flexion de genou.', 'https://pubmed.ncbi.nlm.nih.gov/27660368/'],
    kubo2019: ['Kubo et al. 2019, Eur J Appl Physiol', 'Squat complet > demi-squat pour fessiers (+6,7 % vs +2,2 %) et adducteurs ; quadriceps similaires ; droit fémoral inchangé.', 'https://link.springer.com/doi/10.1007/s00421-019-04181-y'],
    plotkin2023: ['Plotkin et al. 2023, Front Physiol', 'Hip thrust ≈ squat pour la croissance des fessiers ; le squat fait en plus grossir quadriceps et adducteurs.', 'https://pubmed.ncbi.nlm.nih.gov/37877099/'],
    zabaleta2021: ['Zabaleta-Korta et al. 2021, J Sports Sci', 'Le leg extension fait grossir le droit fémoral, le squat presque pas.', 'https://doi.org/10.1080/02640414.2021.1929736'],
    larsen2025le: ['Larsen et al. 2025, J Sports Sci', 'Leg extension buste incliné en arrière (hanche à 40°) : plus de croissance du droit fémoral qu’assis droit.', 'https://pubmed.ncbi.nlm.nih.gov/39699974/'],
    kassiano2023: ['Kassiano et al. 2023, J Strength Cond Res', 'Mollets : partielles en position étirée ≥ amplitude complète pour le gastrocnémien.', 'https://pubmed.ncbi.nlm.nih.gov/37015016/'],
    curls2025: ['Étude préacher vs incliné, Int J Sports Med 2025', 'Curl pupitre : plus de croissance distale ; curl incliné : un peu plus proximale.', 'https://pubmed.ncbi.nlm.nih.gov/39809454/'],
    pedrosa2023: ['Pedrosa et al. 2023, Sports', 'Curl pupitre : la portion bras tendu (biceps étiré) fait plus grossir le bas du biceps.', 'https://pubmed.ncbi.nlm.nih.gov/36828324/'],
    larsen2025lat: ['Larsen et al. 2025, Front Physiol', 'Élévations latérales câble ≈ haltères pour le deltoïde latéral (24 pratiquants entraînés).', 'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12277279/'],
    pecemg2022: ['Étude EMG haute densité 2022', 'Développé incliné : l’activité se déplace vers le faisceau claviculaire du pectoral.', 'https://pubmed.ncbi.nlm.nih.gov/34644424/'],
    lusk2010: ['Lusk et al. 2010, J Strength Cond Res', 'Tirage vertical : prise pronation ≥ supination pour l’activité du grand dorsal ; la largeur compte peu.', 'https://pubmed.ncbi.nlm.nih.gov/20543740/'],
  };

  // ---- Fiches exercices ----
  // m : muscles · how : pourquoi le mouvement cible ces muscles · len : long | mid | short (position où la tension culmine)
  // ev : [niveau, phrase, ...refs]
  const EX = {
    inclineDbPress: { m: 'Grand pectoral (faisceau claviculaire surtout), deltoïde antérieur, triceps',
      how: 'Le faisceau claviculaire part de la clavicule vers le bras : en inclinant le banc (30–45°), la trajectoire de poussée suit mieux ses fibres. Les haltères permettent de descendre plus bas qu’une barre, donc d’étirer le pectoral sous charge.',
      len: 'long', ev: ['modéré', 'L’EMG et une étude de section musculaire vont dans le même sens (plus de haut de pec en incliné), sur de petits effectifs.', 'pecemg2022'] },
    flatDbPress: { m: 'Grand pectoral (faisceau sterno-costal), deltoïde antérieur, triceps',
      how: 'Adduction horizontale de l’épaule et extension du coude : le banc plat aligne la poussée avec la partie moyenne et basse du pectoral. Amplitude libre en bas, chaque bras stabilise seul.',
      len: 'long', ev: ['solide', 'Les développés font grossir les pectoraux, c’est l’un des résultats les mieux établis ; la répartition par faisceau est moins certaine.', 'schoenfeld2017vol'] },
    machineBenchPress: { m: 'Grand pectoral, triceps, deltoïde antérieur',
      how: 'Même geste que le développé couché, mais trajectoire guidée : moins de stabilisation, donc tu peux t’approcher de l’échec sans risque de perdre la barre.',
      len: 'mid', ev: ['solide', 'Mêmes muscles que le développé libre ; la stabilité aide à aller près de l’échec, qui compte pour la croissance.', 'robinson2024'] },
    chestPressMachine: { m: 'Grand pectoral, triceps, deltoïde antérieur',
      how: 'Développé guidé : la machine supprime l’équilibre, le muscle est le seul facteur limitant. Utile en deuxième ou troisième exercice quand la fatigue rend les haltères instables.',
      len: 'mid', ev: ['solide', 'Comme les autres développés ; aucune preuve qu’une version libre fasse mieux grossir à effort égal.', 'robinson2024'] },
    inclineMachinePress: { m: 'Grand pectoral (faisceau claviculaire), deltoïde antérieur, triceps',
      how: 'La version guidée du développé incliné : même orientation des fibres, stabilité en plus.',
      len: 'mid', ev: ['modéré', 'Même logique que l’incliné haltères.', 'pecemg2022'] },
    cableFly: { m: 'Grand pectoral (isolé), deltoïde antérieur en secondaire',
      how: 'Adduction horizontale pure, coude fixe : le triceps ne travaille plus, le pectoral fait tout. Le câble garde une tension quand les bras sont ouverts, là où le muscle est étiré.',
      len: 'long', ev: ['faible', 'Logique biomécanique solide, mais pas d’essai comparant directement sa croissance à celle d’un développé.'] },
    cableCrossover: { m: 'Grand pectoral (fibres basses si les poulies sont hautes)',
      how: 'Écarté aux poulies : la direction du câble choisit les fibres. Poulies hautes → bras qui descendent → partie basse du pectoral ; poulies basses → partie haute.',
      len: 'long', ev: ['faible', 'Fondé sur l’orientation des fibres et l’EMG, pas sur des mesures de croissance.', 'vigotsky2018'] },
    pecDeck: { m: 'Grand pectoral (isolé)',
      how: 'Adduction horizontale guidée et stable : on peut aller près de l’échec en sécurité. La tension en position étirée dépend de la came de la machine.',
      len: 'mid', ev: ['faible', 'Isolation classique ; pas d’essai spécifique.'] },
    dbShoulderPress: { m: 'Deltoïde antérieur, deltoïde latéral (en partie), triceps, trapèze supérieur',
      how: 'Flexion et abduction de l’épaule au-dessus de la tête. Le faisceau antérieur fait l’essentiel ; le latéral participe, mais pas assez pour se passer d’élévations latérales.',
      len: 'mid', ev: ['modéré', 'Mouvement de base des épaules ; le développement du deltoïde latéral par le développé seul reste limité.'] },
    machineShoulderPress: { m: 'Deltoïde antérieur, deltoïde latéral (en partie), triceps',
      how: 'Développé au-dessus de la tête guidé : utile en ouverture d’une séance épaules quand on veut charger sans gérer l’équilibre.',
      len: 'mid', ev: ['modéré', 'Comme le développé militaire.'] },
    lateralRaiseDb: { m: 'Deltoïde latéral',
      how: 'Abduction de l’épaule dans le plan de l’omoplate. C’est le faisceau qui donne la largeur, et presque aucun autre exercice ne le charge vraiment. Avec un haltère, la tension culmine bras à l’horizontale (muscle raccourci).',
      len: 'short', ev: ['modéré', 'Câble et haltères font grossir le deltoïde latéral de façon similaire : choisis selon ton confort.', 'larsen2025lat'] },
    cableLateralRaise: { m: 'Deltoïde latéral',
      how: 'Même geste qu’aux haltères, mais le câble met la tension en bas, bras le long du corps, là où le muscle est étiré. Un bras à la fois, pour l’amplitude.',
      len: 'long', ev: ['modéré', 'L’avantage attendu du câble (tension étirée) ne s’est pas vérifié : résultats similaires aux haltères.', 'larsen2025lat'] },
    rearDeltFly: { m: 'Deltoïde postérieur, rhomboïdes, trapèze moyen',
      how: 'Abduction horizontale (ouvrir les bras vers l’arrière). Les développés ne touchent pas l’arrière de l’épaule ; ce travail équilibre l’articulation.',
      len: 'mid', ev: ['faible', 'Rôle d’équilibre fondé sur l’anatomie ; peu d’essais de croissance.'] },
    facePull: { m: 'Deltoïde postérieur, rotateurs externes (infra-épineux, petit rond), trapèze moyen et inférieur',
      how: 'Tirage vers le visage avec rotation externe en fin : combine l’arrière de l’épaule et les muscles qui stabilisent la tête de l’humérus, peu sollicités par le reste du programme.',
      len: 'short', ev: ['faible', 'Justifié par l’anatomie et l’EMG ; la « santé de l’épaule » est un consensus de terrain, pas un résultat d’essai.', 'vigotsky2018'] },
    triPushdownRope: { m: 'Triceps (3 chefs), bras le long du corps',
      how: 'Extension du coude bras le long du corps. Le long chef du triceps s’insère sur l’omoplate : épaule neutre, il est relativement raccourci, donc moins sollicité que bras au-dessus de la tête.',
      len: 'short', ev: ['modéré', 'Fonctionne, mais l’extension bras au-dessus de la tête a fait mieux grossir le triceps dans une comparaison directe.', 'maeo2023tri'] },
    triUnilateralCable: { m: 'Triceps, bras le long du corps',
      how: 'Comme la corde, un bras à la fois : corrige un déséquilibre gauche/droite et permet de bien finir l’extension.',
      len: 'short', ev: ['modéré', 'Même limite que le pushdown : long chef peu étiré.', 'maeo2023tri'] },
    triOverheadDb: { m: 'Triceps, surtout le long chef',
      how: 'Bras au-dessus de la tête, le long chef (qui traverse l’épaule) est étiré au maximum en bas du mouvement. C’est le meilleur angle pour lui.',
      len: 'long', ev: ['modéré', 'Plus de croissance du triceps qu’en bras neutre, surtout le long chef, malgré des charges plus légères (un essai, petit échantillon).', 'maeo2023tri'] },
    ezBarTriceps: { m: 'Triceps (long chef partiellement étiré)',
      how: 'Barre au front, bras légèrement inclinés vers l’arrière : l’épaule fléchie étire en partie le long chef. Compromis entre charge et étirement.',
      len: 'long', ev: ['faible', 'Extrapolé de l’effet bras au-dessus de la tête ; pas d’essai direct.', 'maeo2023tri'] },
    dipsOrPushdown: { m: 'Triceps, bas des pectoraux, deltoïde antérieur (dips)',
      how: 'Les dips sont un mouvement de poussée polyarticulaire : lourds pour le triceps et le bas du pec. La corde est la version plus douce pour les épaules.',
      len: 'mid', ev: ['faible', 'Mouvement classique ; peu d’essais de croissance. Les épaules sensibles préfèrent la corde.'] },
    latPulldownWide: { m: 'Grand dorsal, grand rond, biceps, rhomboïdes, trapèze inférieur',
      how: 'Le grand dorsal ramène le bras vers le corps (adduction et extension de l’épaule) : tirer les coudes vers les hanches, pas la barre avec les mains. En haut, bras tendus, il est étiré.',
      len: 'long', ev: ['faible', 'Le grand dorsal est fortement actif ; la largeur de prise change peu son activité (EMG).', 'lusk2010'] },
    latPulldownNeutral: { m: 'Grand dorsal, grand rond, biceps, brachial',
      how: 'Prise neutre : les coudes descendent devant le corps, trajectoire d’extension de l’épaule, souvent plus forte et plus confortable pour les épaules.',
      len: 'long', ev: ['faible', 'Pas de différence de croissance démontrée entre prises ; choisis celle qui te permet la meilleure amplitude.', 'lusk2010'] },
    pullUp: { m: 'Grand dorsal, grand rond, biceps, trapèze inférieur, abdominaux (gainage)',
      how: 'Le tirage vertical au poids du corps : même fonction que le tirage poulie, avec plus de gainage. Prise pronation : biceps un peu moins impliqué.',
      len: 'long', ev: ['faible', 'Équivalent fonctionnel du tirage vertical ; pas d’essai montrant une supériorité pour le dos.', 'lusk2010'] },
    chinUp: { m: 'Grand dorsal, biceps (fortement), grand rond',
      how: 'Paumes vers soi : le biceps est en position favorable et travaille davantage. Bon compromis dos + bras.',
      len: 'long', ev: ['faible', 'Fondé sur la fonction du biceps (supinateur) ; peu d’essais de croissance.'] },
    dbRow: { m: 'Grand dorsal, rhomboïdes, trapèze moyen, deltoïde postérieur, biceps',
      how: 'Tirer le coude vers la hanche suit la ligne du grand dorsal (extension de l’épaule). En unilatéral, l’omoplate bouge librement : plus d’amplitude, et le bras libre stabilise le dos.',
      len: 'mid', ev: ['faible', 'Mouvement de base du dos ; la répartition dorsal/haut du dos dépend surtout de la trajectoire du coude.'] },
    cableRowClose: { m: 'Rhomboïdes, trapèze moyen, grand dorsal, biceps',
      how: 'Tirage horizontal coudes serrés : rapprocher les omoplates sollicite le milieu du dos ; coudes près du corps, le grand dorsal participe aussi. Le câble garde la tension en position étirée, bras devant.',
      len: 'mid', ev: ['faible', 'Fondé sur l’anatomie et l’EMG.'] },
    seatedCableRow: { m: 'Rhomboïdes, trapèze moyen, grand dorsal, biceps',
      how: 'Comme le tirage serré, en position assise stable : on peut pousser plus près de l’échec sans que le bas du dos limite.',
      len: 'mid', ev: ['faible', 'Fondé sur l’anatomie et l’EMG.'] },
    barbellRow: { m: 'Tout le dos (grand dorsal, trapèzes, rhomboïdes), érecteurs du rachis en gainage, biceps',
      how: 'Le rowing le plus lourd : buste penché, les érecteurs du rachis tiennent la position pendant que le dos tire. Il fatigue le bas du dos, d’où sa place tôt dans la séance.',
      len: 'mid', ev: ['faible', 'Mouvement de base ; peu d’essais comparatifs entre rowings.'] },
    tbarRow: { m: 'Grand dorsal, trapèzes, rhomboïdes, biceps',
      how: 'Rowing lourd avec appui ou trajectoire fixe : moins de contrainte lombaire que la barre libre.',
      len: 'mid', ev: ['faible', 'Mouvement de base ; peu d’essais comparatifs.'] },
    dbCurlSupine: { m: 'Biceps brachial, brachial, brachio-radial',
      how: 'Le biceps fléchit le coude et tourne l’avant-bras paume vers le haut : supiner en montant le fait travailler sur ses deux fonctions.',
      len: 'mid', ev: ['modéré', 'Les curls font grossir les fléchisseurs du coude ; la variante influe surtout sur la région qui grossit.', 'curls2025'] },
    hammerCurl: { m: 'Brachial, brachio-radial, biceps',
      how: 'Prise neutre : le biceps perd son avantage de supinateur, le brachial (sous le biceps) et le brachio-radial (avant-bras) prennent le relais. Grossir le brachial pousse le biceps vers l’extérieur.',
      len: 'mid', ev: ['faible', 'Fondé sur l’anatomie fonctionnelle ; peu d’essais directs.'] },
    inclineDbCurl: { m: 'Biceps (long chef étiré), brachial',
      how: 'Assis incliné, les bras pendent derrière le buste : l’épaule en extension étire le long chef du biceps, qui traverse l’épaule.',
      len: 'long', ev: ['modéré', 'Un peu plus de croissance dans la partie haute du bras que le curl pupitre (essai de 63 femmes, écart faible).', 'curls2025'] },
    machinePreacherCurl: { m: 'Biceps (partie basse), brachial',
      how: 'Bras posés devant sur le pupitre : la tension culmine en bas, coude presque tendu, là où le biceps est étiré au niveau du coude. La machine supprime l’élan.',
      len: 'long', ev: ['modéré', 'Plus de croissance dans la partie basse (distale) du biceps que le curl incliné ; la portion bras tendu est la plus efficace.', 'curls2025', 'pedrosa2023'] },
    cableCurl: { m: 'Biceps, brachial',
      how: 'Le câble garde une tension régulière sur toute l’amplitude, y compris en bas, où l’haltère n’en met presque pas.',
      len: 'mid', ev: ['faible', 'Variante de curl ; pas d’essai spécifique.'] },
    straightBarCurl: { m: 'Biceps, brachial',
      how: 'Barre droite : supination forcée et fixe, charge élevée possible. Contrainte possible pour les coudes et les poignets.',
      len: 'mid', ev: ['faible', 'Variante classique ; pas d’avantage démontré sur les haltères.'] },
    gobletSquat: { m: 'Quadriceps (vastes), grand fessier, grand adducteur ; ischios peu sollicités',
      how: 'Flexion de genou et de hanche sous charge. Plus on descend, plus fessiers et adducteurs sont étirés. Le droit fémoral (seul quadriceps qui traverse la hanche) reste à longueur à peu près constante, donc grossit peu.',
      len: 'long', ev: ['solide', 'Squat complet : plus de fessiers et d’adducteurs qu’un demi-squat, quadriceps similaires ; droit fémoral peu développé par le squat.', 'kubo2019', 'zabaleta2021'] },
    legPress: { m: 'Quadriceps, grand fessier, adducteurs',
      how: 'Même travail que le squat sans charge sur la colonne : on peut pousser les quadriceps près de l’échec sans que le dos ou l’équilibre limitent. Pieds hauts : plus de hanche ; pieds bas : plus de genou.',
      len: 'long', ev: ['modéré', 'Les mécanismes du squat s’appliquent ; la profondeur reste le levier principal pour les fessiers.', 'kubo2019'] },
    hackSquat: { m: 'Quadriceps (fortement), fessiers',
      how: 'Squat guidé dos appuyé : flexion de genou profonde, buste stable. Excellent pour charger les quadriceps en position étirée.',
      len: 'long', ev: ['modéré', 'Logique du squat profond ; peu d’essais spécifiques.', 'kubo2019'] },
    walkingLunge: { m: 'Quadriceps et grand fessier de la jambe avant, adducteurs',
      how: 'Travail unilatéral : chaque jambe porte seule, le grand fessier de la jambe avant est étiré en bas. Demande de l’équilibre, d’où sa place après les mouvements les plus lourds.',
      len: 'long', ev: ['faible', 'Mécanisme proche du split squat ; peu d’essais de croissance.'] },
    bulgarianSplit: { m: 'Quadriceps, grand fessier, adducteurs (jambe avant)',
      how: 'Pied arrière surélevé : plus d’amplitude pour la jambe avant. Buste penché → plus de fessier ; buste droit → plus de quadriceps.',
      len: 'long', ev: ['faible', 'Fondé sur la biomécanique (amplitude, longueur du fessier) ; peu d’essais directs.'] },
    legExtension: { m: 'Quadriceps, dont le droit fémoral',
      how: 'Seul exercice qui isole l’extension du genou. Le droit fémoral traverse aussi la hanche : le squat le laisse à longueur constante, le leg extension le fait vraiment travailler. Incliner le dossier vers l’arrière l’étire davantage.',
      len: 'mid', ev: ['modéré', 'Le leg extension développe le droit fémoral, que le squat développe peu ; buste incliné, encore plus.', 'zabaleta2021', 'larsen2025le'] },
    rdl: { m: 'Ischios (semi-membraneux, semi-tendineux, long chef du biceps fémoral), grand fessier, érecteurs du rachis',
      how: 'Charnière de hanche jambes presque tendues : les ischios étendent la hanche et sont étirés en bas du mouvement. Les érecteurs tiennent le dos en gainage, d’où la fatigue lombaire.',
      len: 'long', ev: ['modéré', 'Un exercice d’extension de hanche fait plus grossir le long chef du biceps fémoral qu’un exercice de flexion de genou : les deux se complètent.', 'bourne2017'] },
    hipThrust: { m: 'Grand fessier, ischios',
      how: 'Extension de hanche avec la tension maximale en haut, fessier contracté. Peu de contrainte sur le dos et les genoux.',
      len: 'short', ev: ['modéré', 'Croissance des fessiers similaire au squat (essai IRM) ; le squat fait en plus grossir quadriceps et adducteurs. L’EMG plus élevée du hip thrust n’a pas prédit plus de croissance.', 'plotkin2023', 'vigotsky2018'] },
    lyingLegCurl: { m: 'Ischios (flexion du genou)',
      how: 'Flexion du genou. Allongé, la hanche est tendue et les ischios plus raccourcis ; assis, la hanche fléchie les étire. Si tu as le choix, prends la machine assise.',
      len: 'short', ev: ['modéré', 'La version assise a fait mieux grossir les ischios (~+14 % vs ~+9 %).', 'maeo2021ham'] },
    seatedLegCurl: { m: 'Ischios (biarticulaires surtout)',
      how: 'Assis, la hanche fléchie étire les ischios qui traversent la hanche : ils travaillent plus longs qu’allongé.',
      len: 'long', ev: ['modéré', 'Plus de croissance des ischios qu’en version allongée, en 12 semaines.', 'maeo2021ham'] },
    gluteHamRaise: { m: 'Ischios (excentrique), grand fessier',
      how: 'Flexion du genou au poids du corps, freinée à la descente : très exigeant en excentrique pour les ischios.',
      len: 'long', ev: ['faible', 'Proche du Nordic curl, étudié surtout pour la prévention des blessures.', 'bourne2017'] },
    backExtension: { m: 'Grand fessier, ischios, érecteurs du rachis',
      how: 'Extension de hanche sur banc à 45°. Dos neutre et bassin qui bascule : fessiers et ischios. Dos qui s’enroule : érecteurs du rachis.',
      len: 'long', ev: ['faible', 'Fondé sur la biomécanique ; peu d’essais de croissance.'] },
    standingCalf: { m: 'Gastrocnémien (jumeaux), soléaire',
      how: 'Genou tendu, le gastrocnémien (qui traverse le genou) est étiré et travaille à fond. Le bas du mouvement, talon sous la marche, est la partie la plus productive : marque une pause étirée.',
      len: 'long', ev: ['modéré', 'Les répétitions en position étirée font au moins aussi bien grossir le gastrocnémien que l’amplitude complète.', 'kassiano2023'] },
    seatedCalf: { m: 'Soléaire surtout',
      how: 'Genou fléchi, le gastrocnémien est relâché : le soléaire, situé dessous, fait l’essentiel. Complète les mollets debout.',
      len: 'mid', ev: ['faible', 'Fondé sur l’anatomie (gastrocnémien biarticulaire).'] },
    hangingLegRaise: { m: 'Grand droit de l’abdomen, fléchisseurs de hanche (psoas)',
      how: 'Lever les jambes fait surtout travailler les fléchisseurs de hanche ; les abdominaux travaillent quand le bassin s’enroule vers le haut en fin de mouvement.',
      len: 'mid', ev: ['faible', 'Fondé sur la fonction des muscles ; peu d’essais de croissance.'] },
    cableCrunch: { m: 'Grand droit de l’abdomen',
      how: 'Flexion de la colonne contre une charge réglable : c’est la fonction directe du grand droit, que l’on peut charger progressivement.',
      len: 'mid', ev: ['faible', 'Fondé sur la fonction du muscle.'] },
    inclineTreadmill: { m: 'Cardio (mollets, fessiers en léger travail)',
      how: 'Marche en pente : dépense énergétique avec peu d’impact et peu de fatigue pour les jambes.',
      len: 'mid', ev: ['faible', 'Pas un exercice de musculation.'] },
  };

  // ---- Logique des séances intégrées ----
  const TPL = {
    pushA: 'Séance pectoraux d’abord. Deux développés tant que tu es frais (incliné puis plat : haut puis milieu du pec), un écarté pour finir le pec sans le triceps, puis les muscles que les développés ne couvrent pas bien : deltoïde latéral et triceps.',
    pullA: 'Séance dos orientée largeur : tirage vertical en ouverture (grand dorsal), deux rowings pour l’épaisseur, face pull pour l’arrière de l’épaule, puis les biceps, déjà sollicités par tous les tirages.',
    legsA: 'Séance quadriceps : squat en premier (le plus technique et le plus fatigant), presse et fentes pour du volume sans charge sur le dos, leg extension pour le droit fémoral que le squat néglige, puis mollets et abdos.',
    pushB: 'Variante centrée épaules : développé militaire en premier, développé pectoraux guidé, deltoïde latéral au câble, arrière d’épaule, puis triceps.',
    pullB: 'Variante épaisseur : rowing lourd en premier (il fatigue le bas du dos, autant le faire frais), tirage vertical, rowing assis, face pull, puis biceps en deux angles (câble, incliné étiré).',
    legsB: 'Séance chaîne postérieure : soulevé roumain en premier (ischios étirés, dos sollicité), split squat bulgare tant que l’équilibre est frais, hip thrust pour les fessiers en position contractée, leg curl pour la flexion de genou, puis mollets assis et abdos.',
    upperA: 'Haut du corps : poussée et tirage lourds en premier, deux rowings, puis deltoïde latéral et bras. L’alternance poussée/tirage laisse récupérer un groupe pendant que l’autre travaille.',
    upperB: 'Haut du corps (variante) : militaire et rowing lourd, développé guidé, rowing assis, arrière d’épaule, puis bras.',
    p5_push: 'Une seule poussée par semaine ici, complétée par l’Upper : incliné, militaire, développé guidé, latérales, puis triceps (dips avant la corde : le plus lourd d’abord).',
    p5_pull: 'Tractions et rowing lourd en ouverture, tirage vertical prise neutre, face pull, biceps.',
    p5_legs: 'Squat puis soulevé roumain : les deux mouvements les plus exigeants avant la fatigue. Presse, leg curl, mollets, abdos.',
    p5_upper: 'Deuxième dose du haut du corps : développé et rowing, latérales, écarté, bras.',
    p5_lower: 'Deuxième dose des jambes : hack squat, hip thrust, split bulgare, leg curl assis (ischios étirés), mollets assis, abdos.',
    fb4_a: 'Corps entier, accent quadriceps et plan horizontal : on alterne bas/haut du corps pour que chaque groupe récupère pendant le suivant.',
    fb4_b: 'Corps entier, accent charnière de hanche et plan vertical.',
    fb4_c: 'Corps entier, accent fessiers et haut des pectoraux.',
    fb4_d: 'Corps entier en unilatéral et machines : moins de fatigue générale en fin de semaine.',
    fb_a: 'Corps entier : squat, développé, rowing, puis isolations. Chaque muscle revient 3 fois par semaine avec un volume modéré par séance.',
    fb_b: 'Corps entier : soulevé roumain, militaire, tirage vertical, puis presse et bras.',
    fb_c: 'Corps entier : hip thrust, incliné, rowing assis, hack squat, puis isolations.',
    p3_push: 'Seule séance de poussée de la semaine : tout le volume pectoraux, épaules et triceps est ici. Triceps au-dessus de la tête avant la corde, pour le travailler frais dans la position la mieux étayée.',
    p3_pull: 'Seule séance de tirage : tractions et rowing lourd d’abord, tirage serré, face pull, biceps.',
    p3_legs: 'Seule séance de jambes : squat et soulevé roumain en premier, puis presse, hip thrust, leg curl, mollets, abdos.',
    arn_cb_a: 'Pecs et dos ensemble : en alternant poussée et tirage, chaque groupe récupère pendant que l’autre travaille (les supersets antagonistes gardent le volume).',
    arn_sa_a: 'Épaules puis bras en alternance biceps/triceps (antagonistes).',
    arn_l_a: 'Jambes, accent quadriceps.',
    arn_cb_b: 'Pecs et dos, variante machines et barre.',
    arn_sa_b: 'Épaules au câble et bras en variantes (incliné étiré, dips, poulie).',
    arn_l_b: 'Jambes, accent chaîne postérieure.',
    min_a: 'Séance minimaliste : 6 exercices, un par grande fonction (squat, poussée, tirage, flexion de genou, épaule, bras). Le volume est bas, donc chaque série doit être proche de l’échec.',
    min_b: 'Deuxième séance minimaliste : charnière de hanche, poussée inclinée, rowing, presse, curl, mollets.',
    ull_up_a: 'Haut du corps « en position étirée » : chaque exercice charge le muscle là où il est le plus long (développé haltères profond, écarté câble, latérales au câble, triceps au-dessus de la tête, curl incliné).',
    ull_lo_a: 'Bas du corps étiré : squat profond, soulevé roumain, leg curl assis, leg extension dossier incliné, mollets avec pause en bas.',
    ull_up_b: 'Haut du corps étiré, variante : développé plat, tractions bras tendus en bas, latérales au câble, rowing, triceps barre au front, curl pupitre.',
    ull_lo_b: 'Bas du corps étiré, variante : split bulgare, hack squat profond, extension de hanche (les polyarticulaires d’abord), leg curl assis, mollets, abdos.',
    fbs_a: 'Supersets antagonistes : enchaîne les exercices deux par deux (1 puis 2, 3 puis 4…) avec le repos après la paire. Pecs/dos, quadriceps/ischios, triceps/biceps.',
    fbs_b: 'Supersets : épaules/dos, ischios/quadriceps, arrière/côté d’épaule.',
    fbs_c: 'Supersets : haut des pecs/dos, quadriceps/ischios (unilatéral), triceps/biceps en position étirée.',
  };

  // ---- Programmes ----
  const PROG = {
    ppl6: { why: 'Chaque muscle revient 2 fois par semaine avec un volume élevé (12 à 20 séries pour les grands groupes). Ce n’est pas la fréquence en elle-même qui fait grossir : à volume égal, 1, 2 ou 3 fois par semaine donnent des résultats proches. Le PPL sert à loger beaucoup de volume sans séances interminables.',
      who: 'Tu peux t’entraîner 6 fois et tu récupères bien.', limits: 'Six séances par semaine : la régularité est plus difficile à tenir. Si tu en rates souvent, un 4 jours fera mieux.', ev: ['schoenfeld2019freq', 'schoenfeld2017vol', 'pelland2024'] },
    ul4: { why: 'Haut/bas sur 4 jours : chaque muscle 2 fois par semaine, un volume solide, un jour de repos entre la plupart des séances.',
      who: 'Le meilleur compromis pour la plupart des gens qui ont 4 créneaux.', limits: 'Séances denses (6 à 7 exercices) : prévois une heure.', ev: ['schoenfeld2019freq', 'ramoscampo2024'] },
    ppl5: { why: 'PPL puis Upper/Lower : la spécialisation du PPL et une deuxième dose du haut et du bas pour que chaque muscle revienne environ 2 fois.',
      who: '5 créneaux par semaine.', limits: 'Le Lower du vendredi suit les Legs de mercredi de près : soigne la récupération des jambes.', ev: ['schoenfeld2019freq', 'schoenfeld2017vol'] },
    fb4: { why: 'Tout le corps à chaque séance : le volume est réparti, chaque séance pèse moins, et rater un jour ne laisse aucun muscle de côté.',
      who: 'Agenda irrégulier, ou tu préfères des séances moins éprouvantes.', limits: 'Peu de volume par muscle et par séance : les isolations sont plus courtes.', ev: ['ramoscampo2024', 'schoenfeld2019freq'] },
    fb3: { why: '3 séances corps entier : chaque muscle 3 fois par semaine. Très efficace en début de parcours, quand chaque séance est un stimulus fort.',
      who: 'Débutant, ou 3 créneaux disponibles.', limits: 'Pour un pratiquant avancé, le volume hebdomadaire peut devenir juste.', ev: ['ramoscampo2024', 'schoenfeld2017vol'] },
    ppl3: { why: 'Un PPL par semaine : chaque muscle 1 fois, avec tout son volume dans la même séance.',
      who: 'Agenda chargé, préférence pour des séances spécialisées.', limits: 'Une seule séance par muscle, donc beaucoup de séries d’affilée : la qualité des dernières baisse. Les études récentes montrent toutefois peu d’écart avec 2 fois à volume égal.', ev: ['schoenfeld2019freq', 'schoenfeld2016freq'] },
    arnold6: { why: 'Pecs et dos ensemble, épaules et bras ensemble : des groupes antagonistes dans la même séance, qu’on peut enchaîner en supersets.',
      who: 'Tu aimes le volume et tu as 6 créneaux.', limits: 'Volume élevé : surveille la fatigue, notamment des épaules qui travaillent dans les deux séances du haut.', ev: ['zhang2025', 'schoenfeld2017vol'] },
    min2: { why: 'Deux séances corps entier, uniquement des mouvements qui rapportent le plus, au moins 4 séries par semaine par grand muscle : la dose minimale qui fait encore progresser.',
      who: 'Période chargée, reprise, ou tu veux maintenir sans y passer du temps.', limits: 'Progresse moins qu’un programme à plus de volume : la relation dose-réponse joue contre toi. À utiliser comme solution, pas comme idéal.', ev: ['iversen2021', 'schoenfeld2017vol'] },
    ull4: { why: 'Upper/Lower où chaque exercice charge le muscle en position étirée (triceps bras au-dessus de la tête, leg curl assis, curl incliné, mollets en bas…). Les premières études montrent souvent plus de croissance dans ces positions.',
      who: 'Pratiquant intermédiaire curieux d’appliquer les données récentes.', limits: 'Preuve modérée : une méta-analyse de 2025 confirme l’avantage de la position longue, mais l’effet est modeste et repose sur des études souvent petites. Les positions étirées sont aussi plus exigeantes pour les articulations : progresse en douceur.', ev: ['maeo2023tri', 'maeo2021ham', 'kassiano2023', 'longlen2025', 'wolf2023'] },
    fbs3: { why: 'Corps entier en supersets antagonistes (pecs/dos, quadriceps/ischios, triceps/biceps) : les séances durent environ un tiers de moins pour une croissance similaire.',
      who: 'Peu de temps, mais tu veux un vrai volume.', limits: 'Le minuteur de repos ne gère pas encore les paires : enchaîne les deux exercices, puis lance le repos. Plus essoufflant, et il faut deux postes libres en salle.', ev: ['zhang2025', 'iversen2021'] },
  };

  // ---- Principes (feuille « Comprendre ») ----
  const PRINCIPLES = [
    ['Le volume, premier levier', 'Le nombre de séries difficiles par muscle et par semaine est le facteur le mieux relié à la croissance : plus de séries, plus de muscle, avec des rendements décroissants. Repère courant : 10 à 20 séries par semaine pour un grand groupe ; au-delà, le gain continue mais rapporte de moins en moins. Par séance, le bénéfice semble plafonner vers une dizaine de séries pour un même muscle (prépublication).', ['schoenfeld2017vol', 'pelland2024', 'remmert2025']],
    ['La fréquence, un outil de répartition', 'À volume égal, entraîner un muscle 1, 2 ou 3 fois par semaine donne des résultats proches pour le muscle ; la force, elle, profite un peu de la fréquence. Elle sert surtout à répartir le volume pour garder des séries de qualité.', ['schoenfeld2019freq', 'pelland2024']],
    ['Près de l’échec, pas forcément à l’échec', 'La croissance augmente quand les séries s’arrêtent près de l’échec (0 à 3 répétitions en réserve). Mais entre l’échec et 1–2 en réserve, la différence de croissance est faible ou nulle, et l’échec coûte plus de fatigue : garde-le pour la dernière série des isolations.', ['robinson2024', 'refalo2024']],
    ['L’ordre des exercices', 'L’exercice fait en premier progresse le plus en force. Pour la croissance, l’ordre compte peu. D’où la règle : le mouvement que tu veux faire progresser, ou le plus technique, en premier.', ['nunes2021']],
    ['La position étirée', 'Charger un muscle là où il est long (triceps bras au-dessus de la tête, ischios hanche fléchie, mollets talon bas) donne plus de croissance : une méta-analyse de 2025 le confirme sur l’ensemble des études, avec un effet modeste. Quelques essais isolés ne trouvent pas de différence.', ['maeo2023tri', 'maeo2021ham', 'kassiano2023', 'longlen2025']],
    ['Le repos', 'Au-delà d’environ 60 à 90 secondes, rallonger le repos change peu la croissance, mais il en faut assez pour garder tes répétitions d’une série à l’autre, surtout sur les mouvements lourds.', ['singer2024', 'schoenfeld2016rest']],
    ['Le deload, sur signal', 'Une semaine allégée sert à gérer la fatigue, pas à « relancer » la croissance : une semaine d’arrêt n’a pas fait gagner plus de muscle et a un peu freiné la force. L’app ne le propose plus au calendrier, seulement quand la stagnation persiste ou que la fatigue s’accumule.', ['coleman2024', 'bell2023']],
    ['Full body ou split', 'À volume égal, aucune organisation ne gagne : choisis celle que tu tiendras.', ['ramoscampo2024']],
    ['Ce que l’EMG ne dit pas', 'Une forte activation électrique n’est pas une preuve de meilleure croissance. Les fiches précisent quand une affirmation ne repose que sur l’EMG.', ['vigotsky2018']],
  ];

  const LEVEL = { solide: 'Preuve solide', 'modéré': 'Preuve modérée', faible: 'Preuve faible' };
  const LEN_TXT = { long: 'en position étirée', short: 'en position contractée', mid: 'en milieu d’amplitude' };
  const ANTAG = { Pectoraux: ['Dos'], Dos: ['Pectoraux', 'Épaules'], Épaules: ['Dos'], Triceps: ['Biceps'], Biceps: ['Triceps'], Quadriceps: ['Ischios'], Ischios: ['Quadriceps'] };
  const art = (m) => (m === 'Dos' ? 'le dos' : 'les ' + m.toLowerCase());
  const q = (ex) => `« ${ex.name} »`;


  // Portions fines (la catégorie « Épaules » est trop grossière pour raisonner) et précisions d'enchaînement.
  const SUB = { lateralRaiseDb: 'du deltoïde latéral', cableLateralRaise: 'du deltoïde latéral', rearDeltFly: 'du deltoïde postérieur', facePull: 'du deltoïde postérieur et des rotateurs externes' };
  const HINT = {
    legExtension: 'Il travaille le droit fémoral, que le squat et la presse sollicitent peu.',
    lyingLegCurl: 'Flexion du genou : l’autre fonction des ischios, que les charnières de hanche ne font pas.',
    seatedLegCurl: 'Flexion du genou hanche fléchie : les ischios travaillent étirés, la fonction que le soulevé roumain ne couvre pas.',
    hipThrust: 'Il charge le fessier contracté, en complément des mouvements qui le chargent étiré.',
    cableFly: 'Le triceps ne participe plus : le pectoral finit seul.',
    cableCrossover: 'Le triceps ne participe plus : le pectoral finit seul.',
    hammerCurl: 'Prise neutre : le brachial et le brachio-radial prennent le relais.',
    triOverheadDb: 'Bras au-dessus de la tête : le long chef travaille étiré.',
    inclineDbCurl: 'Bras derrière le buste : le long chef du biceps travaille étiré.',
    walkingLunge: 'Unilatéral : chaque jambe porte seule, ce qui révèle et corrige les déséquilibres ; il demande de l’équilibre, d’où sa place après les mouvements lourds.',
    bulgarianSplit: 'Unilatéral : chaque jambe porte seule, ce qui révèle et corrige les déséquilibres ; il demande de l’équilibre, à faire avant la fatigue des isolations.',
  };
  // Raison de chaque étape, déduite des règles (fonctionne aussi pour les séances modifiées).
  function steps(blocks, exOf) {
    const out = []; const seen = [];
    blocks.forEach((b, i) => {
      const ex = exOf(b.exId || b[0]); if (!ex) { out.push(''); return; }
      const sc = EX[ex.id] || {}; const m = ex.musclePrimary; const prev = seen[seen.length - 1];
      const samePrim = seen.filter(p => p.musclePrimary === m && (!SUB[ex.id] || SUB[p.id] === SUB[ex.id]));
      const shares = (a, b) => [a.musclePrimary, ...(a.muscleSecondary || [])].some(x => [b.musclePrimary, ...(b.muscleSecondary || [])].includes(x));
      const asSecondary = seen.filter(p => (p.muscleSecondary || []).includes(m));
      let r;
      if (m === 'Cardio') r = 'En fin de séance pour ne pas fatiguer les jambes avant la musculation.';
      else if (i === 0) r = ex.role === 'compound'
        ? 'Ouverture : le polyarticulaire le plus exigeant, fait frais. L’exercice placé en premier progresse le plus en force, et la technique est plus sûre sans fatigue.'
        : 'Ouverture sur une isolation : priorité donnée à ce muscle, qui reçoit ton meilleur effort.';
      else if (m === 'Abdos' || m === 'Mollets') r = `Petit groupe, peu de fatigue générale et rarement limitant pour le reste : en fin de séance, où tu peux encore l’approcher de l’échec.`;
      else if (ex.role === 'compound' && samePrim.length) {
        const p0 = samePrim[samePrim.length - 1];
        r = `${['Deuxième', 'Troisième', 'Quatrième'][Math.min(2, samePrim.length - 1)]} polyarticulaire pour ${art(m)} après ${q(p0)} : ${p0.pattern === ex.pattern ? 'même geste, autre outil (stabilité et trajectoire différentes)' : 'un autre angle de travail'}, tant que la technique est encore fraîche.`;
      } else if (ex.role === 'compound' && prev && (ANTAG[prev.musclePrimary] || []).includes(m) && !shares(prev, ex)) {
        r = `Alterne avec l’antagoniste de l’exercice précédent (${prev.musclePrimary.toLowerCase()} → ${m.toLowerCase()}) : chaque groupe récupère pendant que l’autre travaille.`;
      } else if (ex.role === 'compound' && asSecondary.length) {
        r = `Ce groupe a déjà travaillé en secondaire sur ${q(asSecondary[0])} ; on cible maintenant ${art(m)} directement.`;
      } else if (ex.role === 'compound') r = 'Nouveau groupe musculaire encore frais : les polyarticulaires passent avant les isolations.';
      else if (SUB[ex.id] && !samePrim.length) r = `Isolation ${SUB[ex.id]}, que les mouvements précédents touchent peu : sans travail direct, cette portion progresse mal.`;
      else if (samePrim.length) {
        const p0 = samePrim[samePrim.length - 1];
        const pl = EX[p0.id] && EX[p0.id].len;
        const lenNote = !HINT[ex.id] && sc.len && pl && pl !== sc.len && (sc.len === 'long' || pl === 'long') ? ` Il charge le muscle ${LEN_TXT[sc.len]}, en complément de ${q(p0)}.` : '';
        r = p0.role === 'compound'
          ? `Isolation après le polyarticulaire : le muscle est déjà pré-fatigué, et un mouvement stable permet d’aller près de l’échec sans que la technique ou un autre muscle limite.${lenNote}`
          : `Deuxième isolation pour ${art(m)} : un autre angle.${lenNote}`;
      } else if (asSecondary.length) {
        r = `Ce muscle a déjà aidé sur ${q(asSecondary[0])}. Le placer après évite qu’une fois fatigué il limite les exercices principaux.`;
      } else r = `Isolation d’un muscle que les mouvements précédents touchent peu : il a besoin de travail direct.`;
      if (HINT[ex.id] && i > 0) r += ' ' + HINT[ex.id];
      out.push(r); seen.push(ex);
    });
    return out;
  }

  window.SCIENCE = { REFS, EX, TPL, PROG, PRINCIPLES, LEVEL, LEN_TXT, steps };
})();
