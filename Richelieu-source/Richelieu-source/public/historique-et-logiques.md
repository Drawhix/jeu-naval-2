# Richelieu — historique et logiques du jeu

Document du 30 décembre 2026. Il raconte comment le jeu a été construit, dans l’ordre des demandes, puis décrit **les règles telles qu’elles sont dans le jeu maintenant**. Quand une ancienne idée a été changée plus tard, c’est la dernière version qui compte.

---

## 1. Historique de la conversation

### L’éditeur de navires

Le jeu a commencé par un outil pour découper les tourelles sur les sprites, puis pour assembler un navire.

- On a abandonné les tourelles dessinées à la main qui doublonnaient l’outil.
- On peut supprimer une tourelle, zoomer, se déplacer une fois zoomé, et utiliser un pinceau plus fin.
- Le surlignage ne doit plus avaler une tourelle voisine.
- Relâcher la souris ne confirme plus tout seul : un bouton confirme. Une gomme sert à corriger, et à détacher un morceau d’une tourelle.
- La sélection suit le trait, avec une légère aide le long des bandes noires qui délimitent l’objet. Seul ce qui est surligné devient une tourelle.
- Sous une tourelle découpée, le trou est rebouché avec la couleur du pont. En jeu, la texture d’origine du pont reste sous la tourelle quand elle tourne.
- Chaque tourelle a ses propres réglages : nombre de tubes, calibre, rechargement, vitesse de rotation, portée, éventail, vitesse d’obus, dégâts, type d’obus, et plusieurs rôles en même temps (par exemple secondaire et DCA).
- La même chose existe pour les torpilles.
- La portée du curseur monte jusqu’à 10 000. Les dégâts montent jusqu’à 3 000. Les points de vie du navire montent jusqu’à 20 000.
- Le pivot se place à la main : ce n’est pas le centre « tourelle + canons », c’est le centre de rotation voulu.
- On peut régler la taille de l’arme posée sur la coque.
- Catégorie ajoutée : canon de casemate, comme un secondaire mais avec un petit angle. Une arme peut être placée sous le pont : seule la partie au-dessus reste visible.
- Les avions d’une catapulte ou d’un pont peuvent être plusieurs types à la fois : chasseur, torpilleur, bombardier, bombardier à ricochet, avion ASM.
- L’onglet du navire règle sa vitesse, sa vitesse de rotation et ses points de vie.
- Les premiers réglages d’une tourelle sont recopiés sur les tourelles identiques pour aller plus vite.
- Quand on prend une arme dans la colonne de droite, une copie reste à droite pour pouvoir la reposer.
- Changer la catégorie d’une tourelle ne change plus les autres.

### Les feuilles de navires

La méthode a changé : une image par navire, coque à gauche, armes à droite. On glisse les armes sur la coque, on indique l’avant, l’angle de tir (jusqu’à 360°, le centre n’est pas forcé sur l’avant), puis on enregistre. Le navire devient jouable sous le nom écrit sur le sprite.

Deux flottes ont été intégrées :

- **Française**, jouable, catégorie « Français » dans l’éditeur. On commence toujours par le Jurien de la Gravière.
- **Allemande**, ennemis uniquement. Les anciens ennemis génériques ont été retirés.

Le sous-marin Surcouf (la version sous-marin, pas le grand croiseur) est mis de côté : sa barre de vie a été reçue, le navire n’est pas encore jouable.

### Le combat, d’abord visuel puis physique

- Les obus sortent de chaque bouche, déjà écartés de la largeur de la tourelle, puis partent en éventail. Ils ne partent plus tous du centre.
- Une tourelle ne tourne que dans son secteur. Si le chemin le plus court traverse un angle interdit, elle fait le détour.
- Les traînées de fumée trop opaques derrière les obus ont été retirées quand elles étaient laides. Les animations de tirs (AP, HE, DCA), d’impacts, de torpilles, de bombes, de bombes à ricochet, de grenades ASM, d’explosions de navire et d’écume de sillage ont été branchées sur les planches fournies.
- L’écume suit le chemin du navire, s’allonge avec la vitesse, disparaît à l’arrêt, et enveloppe les flancs.
- L’eau a été refaite plusieurs fois (tuiles, houle continue, puis une boucle de 16 images).
- La visée ne pointe plus trop devant ni trop sur la proue : chaque canon choisit un point au hasard le long de la cible. Plus le bonus Précision est haut, plus ce point se resserre.
- Les obus, torpilles, bombes et bombes à ricochet gardent l’inertie du lanceur. Tirer vers l’avant ajoute la vitesse du navire. Tirer sur le côté ajoute le déplacement latéral du navire. Tirer vers l’arrière ne ralentit jamais l’obus en dessous de sa vitesse normale. L’anticipation tient compte de ce vecteur.

### Pilotage

- La barre gauche / droite a été inversée une fois, puis corrigée : à gauche le navire va à gauche.
- Un navire est lourd. Après 90° de barre dans le même sens, il perd jusqu’à 50 % de vitesse max en cuirassé ou porte-avions, 35 % en croiseur lourd, 25 % en croiseur léger, 15 % en destroyer.
- En dessous de 20° de barre, il n’est pas ralenti et il continue d’accélérer.
- Le temps pour atteindre la vitesse se compte en ligne droite : environ 15 s (BB, CV), 10 s (CA), 7 s (CL), 5 s (DD). Tourner fort ralentit encore cette accélération.
- La vitesse et la rotation propres de chaque navire (celles de l’éditeur, puis le fichier de flotte envoyé) remplacent les valeurs génériques. Les ennemis utilisent aussi les leurs, sans à-coups.

### Évolution

Plusieurs versions se sont succédé. La version en jeu est celle de la fin :

- Départ au **niveau 0**, sur le Jurien (T1).
- Au **niveau 5**, on choisit d’abord un bonus, puis la ligne : destroyer, croiseur (CL et CA ensemble), ou cuirassé.
- Ensuite le navire change **tout seul** aux niveaux 10 (T3) et 15 (T4). On ne revient jamais en arrière, même si les bonus ne correspondent plus.
- Ce n’est pas « il faut tous les bonus ». C’est le **cumul** des bonus cités qui départage les navires de la ligne. Le total le plus haut gagne.
- Seuls les seuils chiffrés et les canons en trop (Cx) sont obligatoires.
- Deux exceptions passent devant le cumul : BB de T2 avec AV au moins 3 devient le Béarn ; CL-CA de T3 avec AV au moins 5 devient l’Amiral Lartigue. Après le Béarn, la suite vers Lartigue redevient un cumul normal.
- Les canons supplémentaires (Cx) se ramassent tout seuls quand ils tombent.
- On ne change pas de ligne, sauf ces deux passages vers les porte-avions.

L’arbre demandé, et celui qui est dans le jeu :

| Tier | Ligne | Navire | Ce qui le tire vers lui |
| --- | --- | --- | --- |
| 1 | CL | Jurien de la Gravière (1899) | Départ |
| 2 | DD | Bourrasque | As, To, Aa |
| 2 | DD | Jaguar | Vi, Cs, Cp |
| 2 | CL | Duguay-Trouin | As, Cs |
| 2 | CL | Émile Bertin | Vi, Ro |
| 2 | CA (ligne croiseur) | Duquesne | Ta, Cp, Pe |
| 2 | BB | Normandie | Cx+1, Cp, Cs |
| 2 | BB | Courbet | As, Vi, Ro |
| 2 | BB | Bretagne | Ta, Aa, Pe |
| 3 | DD | Le Maillé-Brézé | Aa, ASM |
| 3 | DD | Le Fantasque | Cp, Pe, Pr |
| 3 | DD | Le Terrible | Vi, Ro |
| 3 | DD | Le Hardi | To, As |
| 3 | CL | La Galissonnière | To, Vi, Ro |
| 3 | CL | De Grasse | As, Cs |
| 3 | CA | Suffren | Aa, Pr |
| 3 | CA | Algérie | Ta, Cp, Pe |
| 3 | BB | Dunkerque | Vi, Ro |
| 3 | BB | Strasbourg | Cs, As |
| 3 | BB | Lyon | Cx+1, Cp, Ta |
| 3 | CV | Béarn | depuis un BB, AV au moins 3 |
| 4 | DD | Mogador | Cp, Cs, Vi, Pr, Pe |
| 4 | DD | Cassarde | Aa, ASM, To, As |
| 4 | CL | Bayard | Cs, To |
| 4 | CL | Colbert | As, Aa |
| 4 | CA | Saint-Louis | Vi, Pr, Ro |
| 4 | CA | Brest | Cx+1, Ta, Cp, Pe |
| 4 | BB | Richelieu | Vi, Ro |
| 4 | BB | Jean Bart | Cp, Pe |
| 4 | BB | Gascogne | Pr, As |
| 4 | BB | Clemenceau | Aa, Cs |
| 4 | BB | Flandre | Cx+2, Ta |
| 4 | CV | Joffre | AVB |
| 4 | CV | Painlevé | AVA |
| 4 | CV | Amiral Lartigue | depuis un CL-CA, AV au moins 5 ; depuis le Béarn, cumul Cx+2 et Cp |

La cadence d’une catégorie compte pour moitié dans Cp et Cs, sauf quand le prérequis est As : là la cadence compte en entier.

### Points de vie corrigés à la main

Le Lyon est à 6 500 PV. Le Dunkerque est à 5 620. Le menu ne liste plus chaque navire : dans Paramètres, choisir un navire le met à la place de celui qui est jouable pour les essais. En partie normale, on commence toujours par le Jurien.

### Ennemis allemands

Ils ont le même blindage et la même pénétration que les Français. Leurs dégâts de départ sont divisés par trois **tant que la partie est encore au palier T1**. Les T1 apparaissent plus près, et tous au nord.

Ratios d’apparition : DD ×6, CL ×4, CA ×2, sous-marin ×3, bombardier ×20, torpilleur ×6, BB ×0,7, CV ×0,2.

Le palier dépend du temps, pas du niveau du joueur : un cran toutes les 3 min 45 (T1, T2, T3, puis T4). On ne croise que le palier en cours. Le U-Boot est là à partir du T2, pas au T1.

Boss, au moment où le palier change :

1. deux Emden (le Graf Spee a été retiré de ce rôle) ;
2. Scharnhorst ;
3. Bismarck ;
4. Bismarck et Graf Zeppelin.

Le Scharnhorst est T3, le Bismarck T4.

Chaque ennemi, dès qu’il apparaît (même encore hors de l’écran), bloque les suivants : torpilleur 3 s, bombardier 1 s, DD 10 s, sous-marin 15 s, CL 15 s, CA 30 s, BB 55 s, CV 65 s. Un groupe (50 % du temps) ajoute d’autres navires puis d’autres avions, et le blocage est la somme plus 20 %. Ce blocage s’accélère avec le temps : +30 % dès le début, +100 % à 10 min, +200 % à 20 min, puis +100 % toutes les 10 minutes, en passant par chaque pourcentage entre les deux.

Les BB, CV et boss ont un repère de direction. Les autres ont un repère plus discret, sans dire ce que c’est.

L’expérience est une courbe linéaire. L’objectif retenu : en coulant 85 % des ennemis, le niveau 20 arrive vers 15 minutes. Les quatre premières minutes suivent la même règle (l’exception « niveau 5 en 4 minutes » a été annulée). En pratique le jeu demande 44 points d’expérience par niveau jusqu’au niveau 5, puis 66 ensuite, pour coller à cet objectif avant le premier boss.

### Avions, bonus, puis avaries

Les porte-avions lancent les avions dessinés sur leur pont. Un avion abattu revient en 10 s, moins avec le bonus de remplacement. Le bonus AV ajoute un avion de chaque type sur un porte-avions, ou un chasseur sur un autre navire (avion de catapulte s’il y en a une, sinon un chasseur des porte-avions français).

Les chasseurs vont plus vite (+50 %), restent près du navire s’ils sont peu nombreux, ne se jettent pas tous sur la même cible, et tuent un avion en moins d’une seconde quand ils sont au contact. Un chasseur qui est aussi ASM va d’abord aux sous-marins.

Les bombardiers à ricochet s’alignent sur le flanc et lâchent à trois rebonds. Les bombardiers prennent le navire le plus proche. Les torpilleurs prennent le plus lourd et lâchent de loin. Après l’attaque, l’avion rentre, se répare une seconde sur le pont, puis repart.

Dégâts d’avion, selon le palier **du navire qui les envoie** (ou le palier de la vague, pour les avions ennemis qui apparaissent seuls) :

| | T1–T2 | T3 | T4 |
| --- | --- | --- | --- |
| Torpille d’avion | 500 | 600 | 700 |
| Bombe | 450 | 600 | 1000 |
| Bombe à ricochet | 200 | 400 | 600 |

La torpille d’avion inonde. La bombe à ricochet peut incendier.

Tous les bonus de dégâts, rechargement, vitesse, rotation, régénération, points de vie, pénétration, précision, risques d’incendie et d’inondation sont des **pourcentages de la valeur de base**. Exemple pour les canons principaux : +5, +10, +15, +20, +30 % selon le niveau du bonus.

Tout navire a, avant bonus : 2 % de ses PV max régénérés par seconde, 5 % de réduction du risque d’incendie, 5 % de réduction du risque d’inondation, 30 s pour éteindre un incendie, et 5 % de la barre d’eau vidés par seconde. Le bonus de torpille n’est plus proposé à un navire sans torpille, sauf au T1.

### Coque en trois zones

La coque est coupée en proue (30 % des PV), citadelle (40 %) et poupe (30 %).

- Les PV d’une zone descendent, et son blindage avec, jusqu’à zéro. Quand la zone remonte, le blindage remonte.
- Sous 20 % de PV, la zone prend l’eau jusqu’à repasser au-dessus.
- Plus une zone est détruite, moins le coup se reporte sur la barre du navire. À 0 PV de zone, il ne reste que 10 % du coup.
- Une zone à 0 ne coule pas le navire. L’eau peut le faire.
- Jusqu’à trois incendies, un par zone. Chacun retire 0,5 % des PV max du navire par seconde, et 2 % des PV max par seconde à sa zone. Le feu bloque la régénération de cette zone et celle du navire. Un obus HE ou une bombe à ricochet peut l’allumer.
- Une torpille ouvre une brèche dans la zone touchée et remplit 30 % d’un coup. La brèche ajoute 1,3 % de remplissage par seconde. Une fois colmatée, la zone se vide à 1 % par seconde.
- Le kit de réparation, toutes les 30 s : éteint tous les feux, colmate les brèches, retire 50 % de l’eau de chaque zone, soigne la barre, et répare les zones du double de ce soin.
- L’eau retirée des PV max se reprend quand on vide le compartiment. Si les trois zones sont à 90 % ou plus, le navire coule. Une mort par perte de PV max due à l’eau fait couler. Le reste fait exploser.

La barre à l’écran est la silhouette du navire : vert restant de droite à gauche, eau bleue qui monte avec le pourcentage, et sous la coque une barre totale (vert vivant, gris récupérable, noir perdu à cause de l’eau). Chaque navire français a sa propre silhouette. Les pointillés blancs verticaux sont les vraies limites entre poupe, citadelle et proue. Les flammes en 6 images se posent sur le pont de la zone qui brûle, décalées pour ne pas jouer ensemble.

### Fumée, radar, éperon, ASM

Les destroyers, toutes les 30 s, crachent un nuage pendant 10 s. Le nuage dure 40 s. Il coupe la vue : on tire au hasard dans le nuage qui cache la cible. Celui qui a posé le nuage voit à travers, et les sous-marins aussi. La fumée alliée est transparente. La fumée ennemie est opaque. Un ennemi révélé (radar) est dessiné par-dessus.

Bonus fumigène, destroyers seulement : +1 projette 10 % plus longtemps ; +2 projette 20 % plus longtemps et le nuage grossit jusqu’à 50 % en mourant ; +3 lance des bâtons qui dissipent la fumée ennemie jusqu’à 7 000.

Le bonus Précision ajoute un écho radar : 4 000, puis 8 000, puis 12 000. L’aiguille révèle navire ou sous-marin, même dans la fumée ou sous l’eau. Au niveau 2, les torpilles peuvent toucher tout ce que le radar voit, sous-marins compris. Au niveau 3, le verrouillage des torpilles sur une cible repérée est deux fois plus efficace.

Les grenades ASM ne partent que si un sous-marin est à portée. Le dessin de la grenade est petit, l’explosion ne l’est pas. Elles partent en éventail derrière.

- Sans bonus : une grenade derrière.
- +1 : trois grenades, et les sous-marins sont vus à 2 000.
- +2 : en plus, des grenades lancées jusqu’à 3 000, repérage à 4 000.
- +3 : un avion lâche des grenades jusqu’à 8 000, et tous les avions alliés repèrent les sous-marins à 1 000 autour d’eux.

Deux grenades suffisent à couler un sous-marin. L’éperonnage blesse surtout le plus léger. À poids égal, les deux prennent cher. Ordre : sous-marin, destroyer, croiseur léger, croiseur lourd, puis cuirassé et porte-avions ensemble.

### Blindage

Les tailles suivent la même échelle : le Richelieu (247,85 m) fait 220 pixels. Personne n’est à 0 de blindage de coque. La ceinture, si elle existe, est au milieu. La cloison anti-torpille réduit les torpilles : 45 mm en laisse passer la moitié, et la réduction plafonne à 70 %. Le Joffre, le Painlevé et l’Amiral Lartigue ont une forte cloison. Le Brest et la Flandre sont au-dessus de leur catégorie.

Le ricochet dépend du calibre, de l’angle et de l’épaisseur. De face, un obus AP perce environ son calibre. À angle rasant, même une plaque mince peut renvoyer le coup. L’HE perce mal (environ un tiers) mais blesse un peu et peut incendier même sans percer ; s’il perce, il fait presque les dégâts de l’AP. La DCA perce très mal et explose en zone, surtout contre les avions. Seule la DCA touche les avions. Les torpilles ne touchent pas les avions.

### Téléchargement sur le PC

Le jeu hors ligne est un petit programme Windows à côté des images et du `fleet.json`. On le lance, une fenêtre noire reste ouverte, le jeu s’affiche dans le navigateur. Un patch se télécharge par le lien public du fichier, pas par une carte jointe au message. On copie les nouveaux fichiers dans le dossier du jeu **sans remplacer** `fleet.json`, sinon les navires enregistrés sur le PC seraient écrasés.

---

## 2. Déroulement d’une partie

1. Le menu propose de prendre la mer. Le navire de départ est le Jurien, niveau 0. Le bouton Start n’attend pas un autre choix.
2. On avance, on tourne, les tourelles tirent seules.
3. Chaque ennemi coulé donne de l’expérience. À chaque niveau, trois bonus sont proposés. On en prend un.
4. Au niveau 5, après le bonus, on choisit destroyers, croiseurs ou cuirassés. Le navire correspondant au meilleur cumul apparaît.
5. Aux niveaux 10 et 15, le changement est automatique. Pas de retour arrière.
6. Le temps qui passe fait monter le palier ennemi, indépendamment du niveau du joueur. Un compteur et le palier sont affichés en haut.
7. Mourir par la coque fait exploser. Mourir parce que l’eau a mangé les points de vie fait couler.

Les réglages d’essai (Paramètres) peuvent remplacer le navire jouable pour regarder un bâtiment précis. Ce n’est pas la campagne.

---

## 3. Comment un bonus est chiffré

Cinq paliers reviennent partout. Le niveau 0 du bonus ne change rien. Ensuite :

| Genre | Niveaux | Pourcentages |
| --- | --- | --- |
| Fort, 5 niveaux (dégâts des canons, PV, DCA…) | 1 à 5 | 5, 10, 15, 20, 30 |
| Fort, 3 niveaux (pénétration, cadence, régénération…) | 1 à 3 | 8, 16, 26 |
| Doux, 5 niveaux (vitesse) | 1 à 5 | 4, 8, 12, 17, 22 |
| Doux, 3 niveaux (gouvernail, précision en partie) | 1 à 3 | 8, 15, 22 |
| Remplacement d’avion | 1 à 5 | le délai baisse de 12, 22, 34, 46, 58 % |

Le pourcentage s’applique à la valeur écrite sur le navire, pas à la valeur déjà bonusée.

Qui peut tomber :

- Grenades ASM, torpilles (guidée, rapide, lourde), cadence et puissance des principaux, pénétration, cadence et puissance des secondaires (les casemates suivent les secondaires), gouvernail, vitesse, régénération, points de vie, réparation, précision, fumigène, DCA, avions, et les quatre puissances d’avion plus le remplacement, ignifugé, insubmersible, éperon.
- Les bonus de puissance d’avion et de remplacement ne sortent que sur un porte-avions.
- Les bonus de torpille ne sortent que si le navire a des tubes, ou s’il est encore T1.
- Le fumigène ne sort que sur un destroyer.
- Sur un porte-avions qui a déjà le bonus Avions, un des trois choix peut être remplacé par AVB (bombardiers et torpilleurs, ouvre le Joffre) ou AVA (chasseurs et ricochets, ouvre le Painlevé).

---

## 4. Mouvement

La vitesse de croisière vient de la fiche du navire. 32 nœuds valent 86 pixels par seconde. Sans fiche, la base est 86.

Marcher arrière plafonne à 42 % de la vitesse avant.

La perte de vitesse ne commence qu’au-delà de 20° de barre, et elle grandit jusqu’à 90° de rotation accumulée dans le même sens. Redresser la barre fait oublier cette accumulation. Les plafonds sont 50 % (BB et CV), 35 % (CA), 25 % (CL), 15 % (DD).

L’accélération est celle de la catégorie (15 s, 10 s, 7 s, 5 s pour passer de zéro à la vitesse de croisière). Avec plus de 20° de barre, elle est environ 2,4 fois plus lente. Le bonus Vitesse augmente la vitesse et l’accélération. Le bonus Gouvernail augmente la rotation. Si la fiche a une vitesse de rotation, elle remplace celle de la catégorie.

Les ennemis tournent autour au lieu de foncer droit. Au T1 ils se rapprochent davantage, toujours par le nord, sans se jeter sur la coque.

---

## 5. Tourelles

Une tourelle peut cumuler des rôles. Le rôle actif change selon ce qui est proche :

| Rôles | Comportement |
| --- | --- |
| Principal | Le plus puissant. S’il est à moins de 15° de l’axe actuel et plus près, il passe devant. Si la cible prioritaire demande plus de 20° hors du secteur, on prend la plus puissante encore tirable. |
| Secondaire ou casemate | Le plus proche. Les casemates reçoivent les bonus des secondaires. |
| DCA | L’avion le plus proche dans le secteur. |
| Principal + secondaire | Comme un principal, sauf si un navire entre dans le premier tiers de la portée : alors comme un secondaire. |
| Principal + secondaire + DCA | Pareil, et s’il n’y a pas de navire dans le premier tiers mais un avion si, il prend l’avion. |
| Secondaire + DCA, obus DCA | Secondaire, sauf avion dans les deux tiers de la portée. |
| Secondaire + DCA, autre obus | Secondaire, sauf avion dans le premier tiers. |
| Torpilles | L’ennemi le plus fort. S’il y en a plusieurs à égalité, le plus proche. Elles attendent d’avoir l’angle. Elles ne tirent pas hors secteur. |

La DCA légère tire en continu, coup par coup, peu visible, et éclate en flak sans flash. À partir de 60 mm l’éclat est plus gros. Une tourelle DCA ne tire que si elle peut atteindre : portée, angle, et la bonne cible. Seule la DCA touche les avions. Seules les grenades ASM touchent un sous-marin sous l’eau. Les torpilles ne touchent pas les avions.

Chaque tube d’une tourelle multiple a sa propre bouche. Les obus naissent déjà écartés, puis l’éventail de la fiche les écarte encore. La précision resserre le point visé le long de la coque ennemie. Ce n’est pas un tir unique par salve : chaque obus peut toucher.

Une tourelle dont la zone de coque est trop abîmée (proue pour les pièces avant, poupe pour le reste, sous 22 % de la zone) est considérée hors de combat dans l’affichage d’avarie.

Le pivot utilisé en jeu est celui placé dans l’éditeur.

---

## 6. Obus, angle et blindage

De face, la pénétration restante vaut :

`calibre × type × bonus de pénétration × perte de distance × sinus de l’angle, au carré`

- AP : type = 1. Il perce son calibre de face, un peu moins de loin (jamais en dessous de 82 %).
- HE : type = 0,32.
- DCA : type = 0,08.
- L’angle est 90° de face et 0° en rasance.

En dessous d’un angle plancher (au moins 10°, plus si la plaque est épaisse par rapport au calibre), l’obus ricoche et ne fait rien. S’il a assez de pénétration, il passe. Sinon il éclate dehors.

| Issue | AP | HE | DCA |
| --- | --- | --- | --- |
| Perce | 100 % des dégâts | 90 %, et peut incendier | 35 % |
| N’a pas percé | 0 | 30 %, et peut incendier | 12 % |
| Ricochet | 0 | 0 | 0 |

La DCA explose dès qu’un avion entre dans son rayon (petit sous 60 mm, plus large au-dessus) et fait presque tout ses dégâts aux avions.

La ceinture n’est utilisée que si le coup arrive sur la citadelle et qu’elle est plus épaisse que le blindage de coque. Une zone abîmée voit cette épaisseur baisser dans la même proportion que ses PV. À 0, il n’y a plus de plaque.

La cloison anti-torpille ne concerne que les torpilles. La part qui passe est `1 − min(0,70, mm / 90)`.

Échelle : 220 pixels pour 247,85 m.

Blindage retenu, en millimètres. `coque` n’est jamais nul. `ceinture` à 0 veut dire pas de ceinture. `torpille` est la cloison.

| Navire | Classe | Longueur | Coque | Ceinture | Cloison |
| --- | --- | --- | --- | --- | --- |
| Jurien de la Gravière | CL | 137 m | 45 | 0 | 0 |
| Bourrasque | DD | 105,8 | 13 | 0 | 0 |
| Jaguar | DD | 126,8 | 14 | 0 | 0 |
| Le Maillé-Brézé | DD | 129,3 | 15 | 0 | 0 |
| Le Fantasque, Le Terrible | DD | 132,4 | 16 | 0 | 0 |
| Mogador | DD | 137,5 | 18 | 0 | 0 |
| Le Hardi, Cassarde, Surcouf | DD | 117,2 à 128,6 | 16 | 0 | 0 |
| Duguay-Trouin | CL | 181,3 | 30 | 0 | 0 |
| Émile Bertin | CL | 177 | 30 | 0 | 0 |
| La Galissonnière, De Grasse, Bayard | CL | 179,5 à 188,5 | 40 | 105 | 20 |
| Colbert | CL | 180,5 | 30 | 0 | 0 |
| Duquesne | CA | 191 | 50 | 0 | 0 |
| Suffren | CA | 194 | 30 | 50 | 0 |
| Algérie | CA | 186,2 | 40 | 110 | 40 |
| Saint-Louis | CA | 196 | 45 | 120 | 40 |
| Brest | CA | 200 | 70 | 160 | 55 |
| Courbet, Bretagne | BB | 166 | 80 | 270 | 0 |
| Normandie | BB | 176,6 | 100 | 300 | 20 |
| Lyon | BB | 194,5 | 100 | 300 | 20 |
| Dunkerque | BB | 214,5 | 100 | 225 | 30 |
| Strasbourg | BB | 214,5 | 110 | 283 | 30 |
| Richelieu, Jean Bart, Clemenceau, Gascogne | BB | 247,85 | 150 | 330 | 40 |
| Flandre | BB | 252 | 180 | 380 | 60 |
| Béarn | CV | 182,6 | 40 | 80 | 20 |
| Joffre, Painlevé | CV | 236 | 30 | 0 | 70 |
| Amiral Lartigue | CV | 210 | 40 | 50 | 70 |
| SMS Dresden | CL | 118,3 | 35 | 0 | 0 |
| Z1 | DD | 119 | 13 | 0 | 0 |
| Z23, Z46 | DD | 127 et 126,2 | 16 | 0 | 0 |
| Emden | CL | 155,1 | 25 | 50 | 0 |
| Königsberg, Nürnberg | CL | 174 et 181,3 | 25 | 50 | 15 |
| Deutschland | CA | 186 | 45 | 80 | 45 |
| Admiral Graf Spee | CA | 186 | 45 | 100 | 40 |
| Prinz Eugen | CA | 212,5 | 30 | 80 | 20 |
| Scharnhorst | BB | 234,9 | 80 | 350 | 45 |
| Bismarck | BB | 251 | 145 | 320 | 45 |
| Graf Zeppelin | CV | 262,5 | 40 | 80 | 20 |
| U-Boot VIIC | sous-marin | 67,1 | 18 | 0 | 0 |

Les doutes historiques ont été rapprochés des sister-ships de la même catégorie plutôt que laissés à zéro. Le Duquesne n’a pas de ceinture, mais son bordé de coque est à 50 mm, pas à 30.

---

## 7. Les trois zones, le feu et l’eau

La proue est l’avant, la poupe l’arrière, la citadelle le milieu. Parts de la vie totale : 30 %, 40 %, 30 %.

Un coup sur une zone retire d’abord de la vie de cette zone. La part renvoyée sur la barre du navire vaut `10 % + 90 % × vie restante de la zone`. Une zone pleine transmet tout. Une zone vide n’en transmet plus que 10 %.

La régénération de base est 2 % des PV max par seconde, et autant pour chaque zone, tant qu’elle ne brûle pas. Le bonus Régénération augmente ce chiffre. Un incendie quelque part coupe la régénération de la barre.

Incendie : un par zone. Il dure 30 s avant bonus Ignifugé, qui raccourcit aussi le risque et les dégâts. Tant qu’il brûle : 0,5 % des PV max du navire par seconde, et 2 % des PV max par seconde retirés à la zone. Le risque de départ est réduit de 5 %, plus le bonus.

Inondation : une brèche, ou une zone sous 20 %, ajoute 1,3 % de remplissage par seconde. Sans brèche et au-dessus de 20 %, l’eau se vide à 1 % par seconde. Le bonus Insubmersible réduit le risque, l’eau embarquée et les dégâts des chocs qui inondent. Une torpille pose 30 % d’eau d’un coup dans la zone frappée, après cette réduction.

L’eau d’une zone retire la même fraction des PV max que la zone représente. Citadelle à moitié pleine : 40 % × 50 % = 20 % des PV max indisponibles. Ces points manquent sur la vie restante, pas seulement sur le plafond. Les vider les rend, déjà remplis. Si les trois zones atteignent 90 %, le navire coule.

Le kit, touche de réparation, revient en 30 s (moins avec le bonus Réparation). Il éteint, colmate, enlève la moitié de l’eau partout, rend 8 % des PV max à la barre, et rend le double aux zones.

Sur l’image de coque, le vert recule de droite à gauche, le bleu monte du bas jusqu’en haut à 100 % d’eau, et les flammes jouent sur le pont de la zone, avec un décalage d’images entre proue, citadelle et poupe.

---

## 8. Fumée, radar, ASM, éperon

Fumée des destroyers, joueur et ennemis : toutes les 30 s, 10 s de jet (11 s ou 12 s avec le bonus), un nuage toutes les 0,42 s, chaque nuage vit 40 s et grossit s’il a le bonus +2. Le dessin est l’animation en 6 nuages, images décalées d’un nuage à l’autre. On ne voit pas à travers la fumée d’un autre, sauf si on l’a posée soi-même ou si on est un sous-marin. Le tir aveugle arrose le nuage au lieu du navire. Le radar, quand l’aiguille passe, révèle la cible 4,5 s et elle est alors dessinée au-dessus de la fumée, et tirable.

Radar : 4 000, 8 000 ou 12 000 selon Précision +1, +2, +3. L’image est en haut à droite. +2 autorise les torpilles sur tout ce qui est repéré, y compris sous l’eau. +3 double l’efficacité du verrouillage de ces torpilles.

ASM : les grenades ne partent que s’il y a un sous-marin à portée. Sans bonus, une grenade derrière, dans la portée du sonar de base. +1 en envoie trois en éventail et voit jusqu’à 2 000. +2 en lance aussi vers les sous-marins jusqu’à 3 000 et voit jusqu’à 4 000. +3 ajoute l’avion lance-grenades jusqu’à 8 000. Une grenade fait 520 dégâts avant bonus, sur une zone large. Deux d’entre elles suffisent contre un sous-marin du palier.

Éperon : au contact, le plus léger encaisse 60 % de ses PV max et l’autre 10 %. À égalité, 34 % chacun. Le bonus Éperon baisse ce que l’on subit et augmente ce que l’on inflige. Un même navire ne peut pas ré-éperonner avant 1,3 s.

---

## 9. Avions

L’escadrille est reconstruite à partir des catapultes et du pont du navire joué. Le bonus Avions ajoute des places. Un avion abattu attend 10 s, réduites par Remplacement accéléré, puis réapparaît sur le navire.

Vitesse, rotation, cadence, points de vie et régénération des avions suivent les bonus du navire qui les a envoyés. Les bonus de puissance d’avion ne comptent que pour un porte-avions. Les chasseurs volent 50 % plus vite que les autres et privilégient les avions les plus proches du navire, les autres chasseurs d’abord. Ils ne prennent pas tous la même proie.

Après une attaque sur un navire, l’avion rentre, reste une seconde à quai pour finir sa réparation, puis repart. Les chasseurs trop peu nombreux restent dans un circuit court autour du navire.

Les avions ennemis qui naissent dans une vague utilisent le palier de cette vague pour leurs dégâts. Ceux qu’un porte-avions ennemi lancerait suivent le palier de ce porte-avions.

---

## 10. Apparitions ennemies

Distance minimale : ce qu’un navire à 30 nœuds parcourt en 10 s, pour qu’ils n’entrent pas déjà sur l’écran. Au T1 cette distance est raccourcie, et la direction est le nord.

Le rythme de base est accéléré par `1 + bonus`, avec bonus = 30 % + 7 % par minute pendant les 10 premières minutes, puis 100 % + 10 % par minute ensuite. Donc +100 % à 10 min, +200 % à 20 min, +300 % à 30 min.

Un groupe commence par un tirage sur les gros ratios. Une fois sur deux, on relance tant que le dé le veut : d’abord d’autres navires (DD 50, CL 25, sous-marin 10, CA 10, BB 3, CV 2), puis des avions (torpilleur 70, bombardier 30). Le temps de blocage du groupe est la somme des blocages, plus 20 %.

Les ennemis de T1 frappent trois fois moins fort. Ce malus tombe dès que l’horloge passe au T2, pas quand le joueur change de navire.

L’expérience d’un ennemi est celle de sa fiche de raid. Un canon supplémentaire tombe environ une fois sur cinq quand un navire de surface coule, et il est pris automatiquement.

---

## 11. Où sont les fichiers, sur le PC

À côté de `Richelieu.exe` :

- `index.html` et le dossier `assets` : le programme du jeu.
- `fleet.json` : les navires assemblés sur cette machine. Ne pas l’écraser avec un patch.
- `fx`, `ui`, `ships`, `sheets`, `planes`, `turrets` : images, barres de coque, animations.

Lancer le jeu, c’est double-cliquer l’exécutable et laisser la fenêtre noire ouverte. Fermer cette fenêtre ferme le jeu.
