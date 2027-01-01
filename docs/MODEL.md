# BikeView — hypothèses et limites

Les chiffres servent à préparer une sortie. Le modèle ne garantit ni autonomie, ni vitesse sûre, ni droit de passage. Les valeurs signalées comme hypothèses sont des choix de conception, sans étalonnage terrain. Les seuils produit sont des décisions du projet.

## Tracé et altitude

Un tracé compte de 2 à 60 000 points, entre 5,5 et 11° E et entre 45,5 et 48° N. Ce rectangle déborde des frontières suisses. La limite GPX est de 10 000 000 octets UTF-8. Le lecteur récupère les points de trace ou de route lisibles dans leur ordre, même dans un XML incomplet. Les traces passent avant les routes planifiées. Des tronçons séparés de plus de 500 m sont refusés. Le contrôle de taille porte sur le texte déjà chargé.

Hypothèses géométriques et filtres

- Terre sphérique de rayon moyen arrondi à 6 371 km. Distances par haversine, recalées proportionnellement sur la longueur BRouter quand elle est disponible. Les doublons consécutifs sont fusionnés.
- Altitudes de valeur absolue supérieure ou égale à 10 000 m ignorées. Interpolation linéaire en distance, valeur connue la plus proche aux extrémités, zéro sans données. Sans altitudes, ou avec un trou de plus de 300 m et de 5 % du parcours, la montée et la batterie ne sont pas calculées.
- Un pic isolé dépassant les deux voisins de plus de 3 m et de 35 % de la plus courte distance voisine est interpolé. Aux extrémités, un écart supérieur à 10 m et à 60 % du segment est écarté si les deux voisins diffèrent de moins de 3 m.
- Moyenne par intégration du profil linéaire jusqu’à 20 m de chaque côté, fenêtre symétrique réduite aux extrémités. Le cumul attend une variation de 3 m pour confirmer une direction ou une inversion. Les petites bosses réelles peuvent disparaître.
- Parts de surface pondérées par les longueurs des sections. Les mètres non renseignés sont inconnus. En l’absence de surface explicite, les rues résidentielles, zones de rencontre et routes primaires à tertiaires sont supposées revêtues.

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

Chaque segment utilise la moyenne du parcours avec les multiplicateurs 1 sur revêtement, 1,7 sur gravier, 2,8 sur terrain difficile et 1,4 sur sol inconnu. La position exacte de ces sols manque dans le format partagé.

- Puissance humaine soutenable par niveau de 1 à 4, respectivement 70, 100 (défaut), 135 et 170 W. L’assistance ajoute 1, 2,2 (tour par défaut), 3 ou 4 fois cette puissance en mode éco, tour, sport ou turbo. Pour le rapide, on multiplie ce rapport par 1,55. Plafonds mécaniques supposés de 250 et 500 W, indépendants des limites réglementaires de puissance.
- Pour un moteur Bosch, ce rapport est le niveau d’aide maximal publié : par exemple 0,6 en Eco, 1,4 en Tour, 2,4 en Sport et 3,4 en Turbo sur un Performance Line CX, moins sur les Active Line. Les modes variables entre 1,4 et 3,4 comptent pour 2,4. Les valeurs du Performance Line SX, du Speed et du Cargo Line reprennent le tableau général des modes. Un vélociste ou l’application eBike Flow peuvent les avoir changés.
- Les catégories [25 et 45 km/h de l’OFROU](https://www.astra.admin.ch/dam/astra/fr/dokumente/langsamverkehr/faktenblatt_e-mtb_nr_162_2023.pdf.download.pdf/FicheInformation_VTTe_Nr._162_2023.pdf) déterminent la coupure. On suppose une baisse linéaire sur le dernier km/h avant coupure.
- Puissance requise = somme des forces × vitesse / 0,95 (rendement mécanique supposé). Résolution par 24 dichotomies, plancher numérique de 0,1 m/s. Plafond de 40 km/h ou 50 pour le rapide, réduit à 30, 20 ou 12 km/h pour un changement de cap d’au moins 30°, 55° ou 100°. Ce freinage approximatif s’applique au segment suivant entier.
- On répartit la demande entre cycliste et moteur en proportion des puissances disponibles. En roue libre la consommation est nulle. Rendement électrique supposé de 79 % au pédalier (défaut), 76 % à l’arrière et 73 % à l’avant. Aucune récupération ni pause. Les jambes du trajet donnent la distance cumulée en mètres, la vitesse en m/s et les Wh électriques du seul segment. Conversions exactes par 3,6 pour les km/h et 3 600 pour les Wh à partir de joules.

## Batterie et apprentissage

On ajoute 8 W supposés pour l’écran, l’éclairage et l’électronique pendant tout le trajet, et une relance par kilomètre depuis l’arrêt jusqu’à la vitesse du segment, partagée entre les jambes et le moteur. On suppose une batterie pleine au départ. Capacité utile = Wh nominaux × état de santé (0,5 à 1 selon le plan) × coefficient thermique. Hypothèse de perte de 1 % par degré sous 15 °C jusqu’à 65 % de capacité, sur la température la plus froide retenue. La consommation probable inclut le facteur personnel, initialement 1.

Les marges sont de −15 % et +20 %. Ce sont des scénarios sans probabilité mesurée. Les réserves sont en pourcentage de capacité utile, dans l’ordre inverse des consommations. Une réserve négative chiffre le manque. Sur le scénario haut, au moins 15 % donne « ok », de 0 inclus à 15 % exclus « tight », moins de zéro « no ». La position d’épuisement est interpolée à consommation constante sur le segment. Le temps de trajet suppose l’assistance disponible jusqu’au bout.

Pour l’autonomie, hypothèse d’un kilomètre revêtu sans vent, départ à 500 m, moitié en montée et moitié en descente, avec 10 m de montée par défaut. Le calcul divise la capacité utile par les Wh du kilomètre.

Pour une sortie terminée, fournir la prédiction déjà corrigée. La cible vaut le facteur actuel multiplié par les Wh observés divisés par cette prédiction. Les Wh observés utilisent la part consommée de la capacité corrigée de l’état de santé. On exclut les cibles hors de [0,6, 1,6]. Hypothèse de lissage de 75 % de l’ancien facteur et 25 % de la cible. Le froid peut biaiser cet apprentissage.

## Conseils

Les seuils vestimentaires et de difficulté sont des hypothèses de confort. Le ressenti est abaissé de 1 °C par 10 km/h de déplacement, avec 2 °C de plus retirés sous assistance. Vitesses supposées de 23 et 35 km/h sous assistance ou 12 + 3 × niveau sans moteur. Couche sous 15 °C, veste chaude sous 5 °C, gants sous 8 °C, maillot léger dès 22 °C, eau supplémentaire dès 25 °C. Protection contre la pluie dès 40 % de probabilité ou toute pluie prévue, coupe-vent dès 20 km/h de vent ou sous 16 °C. Vigilance verglas à 3 °C ou moins et chaleur dès 30 °C. Orages de code 95 à 99 et rafales au-delà de 50 km/h.

Le score arrondi plafonne à 100. On additionne 14 points par heure et une charge de 0,45 point par km, 1 par km difficile et 1 par 25 m de montée. La charge hors durée est multipliée par 0,72 sous assistance. Le total est divisé par 0,6 + 0,3 × niveau. Les paliers sont 30, 55 et 80. La suggestion prend les quatre dernières sorties fournies, ajoute 5 % à la distance moyenne arrondie à 100 m et conserve la montée moyenne. Sans historique, on propose 10 km et 100 m de montée par niveau.

Les règles renvoient au BPA pour le [vélo](https://www.bfu.ch/fr/conseils/faire-du-velo) et les [véhicules électriques](https://www.bfu.ch/media/3scho5yy/3-278_factsheet_mm_e-langsamverkehr_fr.pdf). La signalisation locale reste à vérifier. Les séances sont des propositions originales inspirées des principes de l’[OMS](https://www.who.int/initiatives/behealthy/physical-activity) et du [NHS](https://www.nhs.uk/live-well/exercise/how-to-improve-strength-flexibility/). Les durées, répétitions et jours sont des choix de conception. Arrêtez en cas de douleur ou de malaise.
