# BikeView — hypothèses et limites

Les chiffres servent à préparer une sortie. Le modèle ne garantit ni autonomie, ni vitesse sûre, ni droit de passage. Les valeurs signalées comme hypothèses sont des choix de conception, sans étalonnage terrain. Les seuils produit sont des décisions du projet.

## Tracé et altitude

Un tracé compte de 2 à 60 000 points, entre 5,5 et 11° E et entre 45,5 et 48° N. Ce rectangle déborde des frontières suisses. La limite GPX est de 10 000 000 octets UTF-8. Le lecteur récupère les points de trace ou de route lisibles dans leur ordre, même dans un XML incomplet. Les traces passent avant les routes planifiées. Des tronçons séparés de plus de 500 m sont refusés. Le contrôle de taille porte sur le texte déjà chargé.

Hypothèses géométriques et filtres

- Terre sphérique de rayon moyen arrondi à 6 371 km. Distances par haversine, recalées proportionnellement sur la longueur BRouter quand elle est disponible. Les doublons consécutifs sont fusionnés.
- Altitudes de valeur absolue supérieure ou égale à 10 000 m ignorées. Interpolation linéaire en distance, valeur connue la plus proche aux extrémités, zéro sans données. Sans altitudes, ou avec un trou de plus de 300 m et de 5 % du parcours, la montée et la batterie ne sont pas calculées.
- Un pic isolé dépassant les deux voisins de plus de 3 m et de 35 % de la plus courte distance voisine est interpolé. Aux extrémités, un écart supérieur à 10 m et à 60 % du segment est écarté si les deux voisins diffèrent de moins de 3 m.
- Moyenne par intégration du profil linéaire jusqu’à 20 m de chaque côté, fenêtre symétrique réduite aux extrémités. Le cumul attend une variation de 3 m pour confirmer une direction ou une inversion. Les petites bosses réelles peuvent disparaître.

## Calcul des trajets

L’effort choisi (facile, moyen, difficile) agit sur les directions. Avant la recherche, une seule demande à swisstopo donne les altitudes le long de 72 boucles possibles au plus, dessinées en lignes droites. Leur montée par kilomètre les classe : facile prend les plus plates, moyen vise 20 m par km, difficile 42 m par km. Une direction dont plus de 12 % du tracé garde la même altitude passe pour un lac et ne sert qu’en réserve. Entre deux lieux, le trajet qui monte le moins, ou le plus, est pris parmi trois au plus, sans dépasser 1,3 fois la distance du premier. Sans réponse de swisstopo, les directions sont réparties comme avant.

Le relief se lit sur des tronçons de 250 m, car les altitudes ont du bruit. « Plutôt plat » : moins de 12 m de montée par km et moins de 4,5 % de la distance au-dessus de 6 % de pente. « Vallonné » : moins de 18 m par km et moins de 12 %. Au-delà, « Plutôt pentu ». Ces seuils sont un choix de BikeView, pas une norme.

L’effort affiché est personnel : temps en selle, distance, montée, sols difficiles, niveau et aide du moteur donnent une note. Sous 38, facile ; sous 60, moyen ; au-delà, difficile. C’est une estimation.

BikeView demande d’abord ses trajets à Valhalla, sur le serveur de FOSSGIS. Une boucle passe par quatre points posés sur un cercle ou une ellipse, tous en Suisse. Sa longueur est corrigée deux fois au plus, les allers-retours sont coupés, puis les revêtements sont lus avec `trace_attributes`. L’écart visé est de 22 % au plus. Faute de mieux, les boucles les plus proches sont proposées. Les vélos 45 km/h sont guidés comme des cyclomoteurs. Une recherche plus longue que prévu s’arrête avec un message. Un trajet qui sort de Suisse est redemandé en fermant les passages de la frontière et, si besoin, en passant par un point du côté suisse. Si Valhalla ne répond pas ou n’y arrive pas, BRouter prend le relais comme décrit ci-dessous.

## Voitures et revêtement

À la première demande qui en a besoin, BikeView envoie [son profil public](../web/bike.txt) sans données personnelles à `https://brouter.de/brouter/profile`. L’envoi se fait une fois par visite, sauf si le service oublie le profil. Les demandes de trajet indiquent ensuite son identifiant et deux préférences.

- **Voitures** (`profile:quiet`) — 0 Direct, 1 Calme, 2 Loin des voitures. Les deux dernières options pénalisent de plus en plus les grands axes selon leur catégorie et les aménagements cyclables.
- **Revêtement** (`profile:ground`) — 0 Peu importe, 1 Goudronné, 2 Chemins. Goudronné pénalise les sols naturels et, dans une moindre mesure, les sols inconnus. Chemins pénalise les voies revêtues.

Ces choix ne garantissent ni le trafic réel ni le sol rencontré. BRouter utilise un profil standard sans ces paramètres pour les vélos rapides, les VTT en mode Chemins et les vélos de route en mode Direct sauf avec Chemins. Un profil standard prend aussi le relais si l’envoi échoue.

BikeView lit les longueurs et les balises OpenStreetMap renvoyées par BRouter. La balise `surface` prime. L’asphalte, le béton et les dalles comptent comme revêtement, le gravier et le sol compacté comme gravier, la terre, le sable et les pavés irréguliers comme terrain difficile. Une valeur non reconnue reste inconnue. Sans cette balise, `tracktype` indique un revêtement au grade 1, du gravier aux grades 2 et 3 et un terrain difficile aux grades 4 et 5. À défaut, on suppose revêtues les rues résidentielles, zones de rencontre, pistes cyclables et routes de catégorie `unclassified`, `tertiary`, `secondary`, `primary` ou `trunk`, y compris leurs bretelles. Les autres sols restent inconnus.

## Énergie par segment

La masse m comprend vélo, personne et bagages. Pour la pente s = variation d’altitude / longueur horizontale, on approxime la force gravitaire et de roulement par m g (s + Crr). La [pesanteur conventionnelle du NIST](https://physics.nist.gov/cgi-bin/cuu/Value?gn=) vaut 9,80665 m/s².

La [formule de traînée de la NASA](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/drag-equation/) donne ici ρ CdA u |u| / 2. La vitesse relative u vaut la vitesse au sol plus la composante du vent venant de face, projetée par le cosinus de la différence entre provenance et cap. On ignore le vent transversal. Hypothèse atmosphérique simplifiée à l’altitude moyenne z en mètres et à la température T en °C

    ρ = 1,225 kg/m³ × exp(−z / 8500) × 288,15 / (273,15 + T)

On suppose 1,225 kg/m³ au niveau de la mer à 15 °C (288,15 K), une hauteur caractéristique de 8 500 m et un décalage Celsius–kelvin de 273,15. La météo est lue tous les 3 km environ (5 à 13 points), à l’heure de passage calculée en chaque point, et interpolée entre les deux heures voisines. Le vent est interpolé comme un vecteur, donc avec sa direction, puis comparé au cap de chaque segment. Comme il change le temps de trajet, les heures de passage sont recalculées une fois. La prévision est donnée à 10 m du sol ; on garde 60 % de sa vitesse à hauteur de cycliste (profil logarithmique en terrain ouvert, hypothèse). Relief, forêts et maisons peuvent encore beaucoup la changer. Par défaut 15 °C et vent nul. Bornes techniques supposées de −50 à 55 °C et de 0 à 200 km/h.

### Paramètres supposés

| Type | Crr sur revêtement | CdA en m² |
| --- | ---: | ---: |
| Ville | 0,009 | 0,70 |
| Trekking (défaut) | 0,008 | 0,62 |
| Route | 0,005 | 0,40 |
| Gravel | 0,007 | 0,50 |
| VTT | 0,012 | 0,66 |
| Cargo | 0,011 | 0,85 |

Le coefficient de roulement de base est multiplié par 1 sur revêtement, 1,7 sur gravier, 2,8 sur terrain difficile et 1,4 sur sol inconnu. Si le sol change entre deux points, chaque multiplicateur est pondéré par les mètres parcourus sur ce sol dans le segment. Sans localisation des revêtements, on utilise les proportions du parcours entier. Les balises ne renseignent pas assez sur l’adhérence pour modifier les plafonds de vitesse en virage ou en ligne droite.

- Puissance humaine soutenable par niveau de 1 à 4, respectivement 70, 100 (défaut), 135 et 170 W. Hors Bosch, les rapports moteur/cycliste sont 1 en Eco, 2,2 en Tour, 3 en Sport et 4 en Turbo. Pour les autres marques et le Bosch inconnu, on conserve les plafonds estimés de 250 et 500 W et le multiplicateur de 1,55 sur le rapport des vélos rapides. Le Bosch inconnu reprend les rapports 0,6, 1,4, 2,4 et 3,4.
- Pour un moteur Bosch identifié au pédalier, l’aide mécanique est le minimum entre puissance humaine × rapport du mode, puissance de pointe et couple maximal × cadence × π/30. Cadences supposées de 60, 70, 80 et 90 tr/min par niveau. Exemple à 100 W en Turbo, avant coupure, le CX standard donne 340 W et l’Active Line BDU332Y est limité à 293 W par son couple. La pointe sert de plafond sans réduction thermique modélisée. Pour le Hub Line, le couple agit à la roue arrière, avec une vitesse angulaire estimée par la vitesse au sol divisée par un rayon de 0,35 m.
- Le champ `approx` signale au moins une hypothèse. Faute de pointe publiée pour Classic et la génération 2, on estime les watts par le couple maximal à 80 tr/min, arrondi au watt. Les rapports Classic+ et Nyon 2016 servent aussi aux versions antérieures à dérailleur. Les profils à 75 Nm reprennent les pointes des versions à 85 Nm. Le Cargo Line Speed utilise la courbe Cargo et les anciens vélos rapides enregistrés sous `cargo` utilisent ce profil.
- Les modes fixes utilisent les maxima des notices ou, pour le système intelligent, le tableau général Bosch. Les modes variables sont des équivalents constants estimés. Eco+ vaut 0,3, Tour+ 2, Auto 2,4, eMTB 2,1 ou 2,4, eMTB+ 2,9 et Sprint son maximum de 2,8. Limit est estimé à 1,2 avec coupure à 25 km/h sur les Speed équipés (mode annoncé pour l’UE). Une coupure différente empêche de classer les autonomies par le seul rapport. Tous les rapports du Hub Line sont estimés. Les modes disponibles dépendent aussi du fabricant et du logiciel.
- Les profils courants utilisent les valeurs d’usine. Pour la mise à niveau 2.0 au maximum, on modélise les modes compatibles (Auto, Turbo, Cargo, Race et eMTB+) à 6 jusqu’à 15 km/h puis à 4, valeur estimée. La capacité nominale additionne la batterie principale et le prolongateur facultatif en Wh avant correction commune de l’état de santé et du froid.
- Contrôle d’ordre de grandeur sur le plat à 15 °C sans vent, vélo de randonnée de 25 kg, cycliste de 75 kg au niveau 2 sans bagages, PX en Eco, PowerTube 720 neuve. BikeView estime 186,6 km contre un maximum annoncé de 185 km par Bosch (+0,9 %). Le protocole Bosch complet est inconnu. Ce point ne valide ni les montées ni les autres modes.
- Les catégories [25 et 45 km/h de l’OFROU](https://www.astra.admin.ch/dam/astra/fr/dokumente/langsamverkehr/faktenblatt_e-mtb_nr_162_2023.pdf.download.pdf/FicheInformation_VTTe_Nr._162_2023.pdf) déterminent la coupure. On suppose une baisse linéaire sur le dernier km/h avant coupure.
- Puissance requise = somme des forces × vitesse / 0,95 (rendement mécanique supposé). Résolution par 24 dichotomies, plancher numérique de 0,1 m/s. Plafond de 40 km/h ou 50 pour le rapide, réduit à 30, 20 ou 12 km/h pour un changement de cap d’au moins 30°, 55° ou 100°. Ce freinage approximatif s’applique au segment suivant entier.
- On répartit la demande entre cycliste et moteur en proportion des puissances disponibles. En roue libre la consommation est nulle. Rendement électrique supposé de 79 % au pédalier (défaut), 76 % à l’arrière et 73 % à l’avant. Aucune récupération ni pause. Les jambes du trajet donnent la distance cumulée en mètres, la vitesse en m/s et les Wh électriques du seul segment. Conversions exactes par 3,6 pour les km/h et 3 600 pour les Wh à partir de joules.

## Batterie et apprentissage

On ajoute 8 W supposés pour l’écran, l’éclairage et l’électronique pendant tout le trajet, et une relance par kilomètre depuis l’arrêt jusqu’à la vitesse du segment, partagée entre les jambes et le moteur. La charge au départ, pleine par défaut, se règle de 10 à 100 %. Les réserves affichées restent en pourcentage d’une batterie pleine. Capacité utile = Wh nominaux × état de santé (0,5 à 1 selon le plan) × coefficient thermique. Hypothèse de perte de 1 % par degré sous 15 °C jusqu’à 65 % de capacité, sur la température la plus froide retenue. La consommation probable inclut le facteur personnel, initialement 1.

Les marges sont de −15 % et +20 %. Ce sont des scénarios sans probabilité mesurée. Les réserves sont en pourcentage de capacité utile, dans l’ordre inverse des consommations. Une réserve négative chiffre le manque. Sur le scénario haut, au moins 15 % donne « ok », de 0 inclus à 15 % exclus « tight », moins de zéro « no ». La position d’épuisement est interpolée à consommation constante sur le segment. Le temps de trajet suppose l’assistance disponible jusqu’au bout.

Avec **Sans météo**, la batterie est calculée à 15 °C et sans vent, selon le vélo, la personne, les bagages, la pente et le revêtement. Le temps de trajet, les vêtements et l’apprentissage gardent la météo.

Pour l’autonomie, hypothèse d’un kilomètre revêtu sans vent, départ à 500 m, moitié en montée et moitié en descente, avec 10 m de montée par défaut. Le calcul divise la capacité utile par les Wh du kilomètre.

Pour une sortie terminée, fournir la prédiction déjà corrigée. La cible vaut le facteur actuel multiplié par les Wh observés divisés par cette prédiction. Les Wh observés utilisent la part consommée de la capacité corrigée de l’état de santé. On exclut les cibles hors de [0,6, 1,6]. Hypothèse de lissage de 75 % de l’ancien facteur et 25 % de la cible. Le froid peut biaiser cet apprentissage.

## Conseils

Les seuils vestimentaires et de difficulté sont des hypothèses de confort. Le ressenti est abaissé de 1 °C par 10 km/h de déplacement, avec 2 °C de plus retirés sous assistance. Vitesses supposées de 23 et 35 km/h sous assistance ou 12 + 3 × niveau sans moteur. Couche sous 15 °C, veste chaude sous 5 °C, gants sous 8 °C, maillot léger dès 22 °C, eau supplémentaire dès 25 °C. Protection contre la pluie dès 40 % de probabilité ou toute pluie prévue, coupe-vent dès 20 km/h de vent ou sous 16 °C. Vigilance verglas à 3 °C ou moins et chaleur dès 30 °C. Orages de code 95 à 99 et rafales au-delà de 50 km/h.

Les meilleurs moments pour partir comparent les heures de jour des prochains jours selon la pluie, le ressenti et le vent. Une heure d’orage écarte le départ. Ce score de confort est un choix de conception. Un départ est proposé seulement si la prévision couvre tout le trajet et si l’arrivée, recalculée avec le vent de cette heure, précède le coucher du soleil de 30 minutes.

Le score de difficulté arrondi plafonne à 100. On additionne 14 points par heure et une charge de 0,45 point par km, 1 par km difficile et 1 par 25 m de montée. La charge hors durée est multipliée par 0,72 sous assistance. Le total est divisé par 0,6 + 0,3 × niveau. Les paliers sont 30, 55 et 80. La suggestion prend les quatre dernières sorties fournies, ajoute 5 % à la distance moyenne arrondie à 100 m et conserve la montée moyenne. Sans historique, on propose 10 km et 100 m de montée par niveau.

Les règles renvoient au BPA pour le [vélo](https://www.bfu.ch/fr/conseils/faire-du-velo) et les [véhicules électriques](https://www.bfu.ch/media/3scho5yy/3-278_factsheet_mm_e-langsamverkehr_fr.pdf). La signalisation locale reste à vérifier. Les séances sont des propositions originales inspirées des principes de l’[OMS](https://www.who.int/initiatives/behealthy/physical-activity) et du [NHS](https://www.nhs.uk/live-well/exercise/how-to-improve-strength-flexibility/). Les durées, répétitions et jours sont des choix de conception. L’objectif de la semaine est de 150 minutes d’endurance et de 2 jours de renforcement. Les balades comptent avec leurs pauses, comme le home-trainer et la récupération active ; le renforcement compte en jours, pas en minutes d’endurance. Arrêtez en cas de douleur ou de malaise.
