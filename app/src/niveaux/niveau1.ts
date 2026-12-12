// Niveau 1 — Le cabinet de curiosités (maquette en formes simples).
// Schéma validé : docs/niveau-1.md. Repère : x vers la droite (est), z vers
// l'entrée (sud), y vers le haut ; la porte du fond est du côté des z négatifs.
import * as THREE from 'three';
import {
  MATIERES as M,
  boite,
  cylindre,
  sphere,
  engrenage,
  textureSymbole,
  textureAnneau,
  textureTexte,
  dessinSymbole,
  zoneDeTouche,
  matiere,
  ombres,
  type Symbole,
} from '../moteur/formes';
import {
  appartientA,
  meneA,
  pieceDe,
  type Article,
  type Assemblage,
  type EntreeCarnet,
  type Etape,
  type EtatNiveau,
  type Indice,
  type Lieu,
  type Moteur,
  type Niveau,
  type ObjetInteractif,
  type Piece,
  type PorteSuivante,
  type Utilisation,
  type VueRapprochee,
} from './types';

const LARGEUR = 6;
const PROFONDEUR = 5;
const HAUTEUR = 2.8;
const OUEST = -LARGEUR / 2;
const EST = LARGEUR / 2;
const NORD = -PROFONDEUR / 2;
const SUD = PROFONDEUR / 2;

function vue(
  cible: [number, number, number],
  distance: number,
  azimut: number,
  hauteur: number,
  options: Partial<VueRapprochee> = {},
): VueRapprochee {
  return {
    cible: new THREE.Vector3(...cible),
    distance,
    distanceMin: distance * 0.55,
    distanceMax: distance * 1.3,
    azimut,
    azimutLibre: 50,
    hauteur,
    hauteurMin: 35,
    hauteurMax: 92,
    ...options,
  };
}

// ---------- Les objets du sac (les mêmes formes servent dans le décor) ----------

/** Poignée en bois tourné, avec sa bague en laiton percée d'un trou carré. */
function formePoignee(): THREE.Group {
  const g = new THREE.Group();
  const manche = cylindre(0.017, 0.07, M.boisClair, 'x', 20);
  const pommeau = sphere(0.024, M.boisClair, -0.04, 0, 0);
  const bague = cylindre(0.02, 0.014, M.laiton, 'x', 20);
  bague.position.x = 0.04;
  const trou = boite(0.004, 0.014, 0.014, M.noir, 0.0475, 0, 0);
  g.add(manche, pommeau, bague, trou);
  return ombres(g);
}

/** Tige en laiton terminée par un bout carré. */
function formeTige(): THREE.Group {
  const g = new THREE.Group();
  g.add(cylindre(0.008, 0.2, M.laiton, 'x'), boite(0.03, 0.016, 0.016, M.laiton, 0.11, 0, 0));
  return ombres(g);
}

/** La poignée montée sur la tige. Le bout carré (qui entre dans l'interrupteur) est à l'origine. */
function formeManette(): THREE.Group {
  const g = new THREE.Group();
  const tige = formeTige();
  tige.position.x = 0.125;
  tige.rotation.y = Math.PI;
  const poignee = formePoignee();
  poignee.position.x = 0.24;
  poignee.rotation.y = Math.PI;
  g.add(tige, poignee);
  return g;
}

/** Clé ancienne : anneau, tige, panneton. L'anneau est du côté des x négatifs. */
function formeCle(): THREE.Group {
  const g = new THREE.Group();
  const anneau = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.004, 10, 24), M.laiton);
  anneau.position.x = -0.04;
  const tige = cylindre(0.004, 0.066, M.laiton, 'x', 14);
  tige.position.x = 0.007;
  g.add(anneau, tige, boite(0.01, 0.016, 0.004, M.laiton, 0.033, -0.01, 0), boite(0.006, 0.011, 0.004, M.laiton, 0.02, -0.008, 0));
  return ombres(g);
}

const RAYON_PETIT = 0.028;
const RAYON_GRAND = 0.06;

function formePetitEngrenage(): THREE.Mesh {
  return engrenage(RAYON_PETIT, 10, 0.008, M.laiton);
}

function formeGrandEngrenage(): THREE.Mesh {
  return engrenage(RAYON_GRAND, 14, 0.012, M.laiton);
}

/** Bougie éteinte sur sa coupelle (posée : l'origine est sous la coupelle). */
function formeBougie(): THREE.Group {
  const g = new THREE.Group();
  const coupelle = cylindre(0.036, 0.008, M.laitonSombre);
  coupelle.position.y = 0.004;
  const cire = cylindre(0.016, 0.11, M.porcelaine);
  cire.position.y = 0.063;
  const meche = cylindre(0.0022, 0.014, M.noir, 'y', 8);
  meche.position.y = 0.125;
  g.add(coupelle, cire, meche);
  return ombres(g);
}

const MAT_CRISTAL = matiere(0x7f6fb0, 0.2, 0.1);

/** Cristal taillé, pointe en haut, sur un petit socle. */
function formeCristal(): THREE.Group {
  const g = new THREE.Group();
  const pierre = new THREE.Mesh(new THREE.OctahedronGeometry(0.042), MAT_CRISTAL);
  pierre.scale.y = 1.5;
  pierre.position.y = 0.075;
  const socle = cylindre(0.03, 0.012, M.boisFonce);
  socle.position.y = 0.006;
  g.add(pierre, socle);
  return ombres(g);
}

const MAT_BOCAL = new THREE.MeshStandardMaterial({ color: 0x8fb8b0, roughness: 0.15, transparent: true, opacity: 0.45 });

/** Bocal en verre fermé par un couvercle. */
function formeBocal(): THREE.Group {
  const g = new THREE.Group();
  const verre = cylindre(0.058, 0.16, MAT_BOCAL);
  verre.position.y = 0.08;
  const couvercle = cylindre(0.046, 0.022, M.boisFonce);
  couvercle.position.y = 0.171;
  g.add(verre, couvercle);
  ombres(g);
  verre.castShadow = false;
  return g;
}

const ARTICLES: Article[] = [
  {
    id: 'poignee',
    nom: 'Poignée en bois',
    description: 'Une poignée en bois tourné. Sa bague en laiton est percée d\'un trou carré.',
    creer: formePoignee,
  },
  {
    id: 'tige',
    nom: 'Tige en laiton',
    description: 'Une tige en laiton. L\'un de ses bouts est carré.',
    creer: formeTige,
  },
  {
    id: 'manette',
    nom: 'Manette',
    description: 'La poignée montée sur la tige : une manette, comme celle qui manque quelque part.',
    creer: formeManette,
  },
  {
    id: 'petit-engrenage',
    nom: 'Petit engrenage',
    description: 'Une petite roue dentée en laiton. Son trou est fin.',
    creer: formePetitEngrenage,
  },
  {
    id: 'grand-engrenage',
    nom: 'Grand engrenage',
    description: 'Une grande roue dentée en laiton. Son trou est large.',
    creer: formeGrandEngrenage,
  },
  {
    id: 'cle',
    nom: 'Clé',
    description: 'Une clé ancienne en laiton. Elle doit bien ouvrir quelque chose.',
    creer: formeCle,
  },
];

// Le cadran : six symboles par anneau, le premier sous le repère au départ.
// La lune, l'étoile et l'œil n'existent chacun que sur un seul anneau.
const CADRAN: Array<{ symboles: Symbole[]; cible: number }> = [
  { symboles: ['carre', 'triangle', 'lune', 'croix', 'goutte', 'eclair'], cible: 2 },
  { symboles: ['losange', 'sablier', 'croix', 'carre', 'etoile', 'triangle'], cible: 4 },
  { symboles: ['goutte', 'eclair', 'losange', 'oeil', 'sablier', 'carre'], cible: 3 },
];

// La boîte de la vitrine : trois molettes marquées de un à six points. Au-dessus de chacune,
// un dessin gravé dit ce qu'il faut compter dans la pièce (cran = nombre - 1).
const POINTS: Symbole[] = ['points1', 'points2', 'points3', 'points4', 'points5', 'points6'];
const MOLETTES: Array<{ dessin: Symbole; nombre: number }> = [
  { dessin: 'bougie', nombre: 4 },
  { dessin: 'cristal', nombre: 3 },
  { dessin: 'bocal', nombre: 2 },
];

const CARNET: EntreeCarnet[] = [
  { id: 'cadran', titre: 'Le cadran du coffret', texte: 'Trois anneaux gravés de symboles tournent sous un repère. Reste à savoir lesquels y amener.' },
  { id: 'lune', titre: 'Au fond de la tasse', texte: 'Une lune est peinte au fond de la tasse, sur le bureau.', symbole: 'lune' },
  { id: 'etoile', titre: 'Sur la peluche', texte: 'Une étoile est cousue sur le t-shirt de la peluche, sur l\'étagère.', symbole: 'etoile' },
  { id: 'oeil', titre: 'Sur le tableau', texte: 'Un œil est peint sur le tableau accroché au mur.', symbole: 'oeil' },
  {
    id: 'boite',
    titre: 'La boîte de la vitrine',
    texte: 'Trois molettes marquées de points, de un à six. Au-dessus de chacune, un dessin gravé : une bougie, un cristal, un bocal.',
  },
];

/** Tours de manivelle (en radians) pour lever le couvercle en entier. */
const COURSE_MANIVELLE = Math.PI * 3;

function adoucir(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function approcher(valeur: number, cible: number, pas: number): number {
  return cible > valeur ? Math.min(cible, valeur + pas) : Math.max(cible, valeur - pas);
}

const ASSEMBLAGES: Assemblage[] = [{ a: 'poignee', b: 'tige', resultat: 'manette' }];

export function creerNiveau1(): Niveau {
  const groupe = new THREE.Group();
  groupe.name = 'niveau-1';
  const objets: ObjetInteractif[] = [];
  const pieces: Piece[] = [];
  const utilisations: Utilisation[] = [];

  /** Déclare un objet interactif : son visuel et sa zone de touche. */
  function interactif(
    id: string,
    nom: string,
    lieu: string,
    visuel: THREE.Object3D,
    zone: THREE.Mesh,
    vueRapprochee: VueRapprochee,
    astuce?: () => string | null,
  ): ObjetInteractif {
    visuel.name = id;
    appartientA(visuel, id);
    appartientA(zone, id);
    // Un visuel déjà rangé dans un autre objet (la serrure sur sa porte) bouge avec lui.
    if (!visuel.parent) groupe.add(visuel);
    // Une zone déjà rangée dans le visuel (tiroir) bouge avec lui.
    if (!zone.parent) groupe.add(zone);
    const objet: ObjetInteractif = { id, nom, lieu, objet: visuel, zone, vue: vueRapprochee, actif: true, astuce };
    objets.push(objet);
    return objet;
  }

  // Ce que le niveau retient de l'avancée du joueur.
  let manetteEnPlace = false;
  let cadranResolu = false;
  /** Le spot éclaire la table. Tant qu'il est éteint, rien ne bouge sur le coffret (demande de Mauro). */
  let eclaire = false;
  const TROP_SOMBRE = 'Il fait trop sombre pour toucher au coffret : tu n\'y vois rien. Trouve de la lumière.';
  let petitPose = false;
  let grandPose = false;
  /** Avancée de la manivelle : 0 = couvercle fermé, 1 = levé. */
  let progression = 0;
  let vitrineOuverte = false;
  let ouvertureVitrine = 0;
  let boiteOuverte = false;
  let ouvertureBoite = 0;
  let clePosee = false;
  let sortieOuverte = false;
  let ouvertureSortie = 0;

  /** Déclare une pièce manipulable ; les objets 3D donnés la désignent sous le doigt. */
  function piece<T extends Piece>(p: T, ...touches: THREE.Object3D[]): T {
    pieceDe(p.objet, p.id);
    for (const t of touches) pieceDe(t, p.id);
    pieces.push(p);
    return p;
  }

  // ---------- La pièce ----------
  const sol = boite(LARGEUR, 0.1, PROFONDEUR, M.sol, 0, -0.05, 0);
  sol.castShadow = false;
  sol.name = 'sol';
  const plafond = boite(LARGEUR, 0.1, PROFONDEUR, M.plafond, 0, HAUTEUR + 0.05, 0);
  plafond.name = 'plafond';
  // Le mur du fond est percé à l'endroit de la porte : derrière, un bout de couloir.
  const LARGEUR_PORTE = 0.95;
  const HAUTEUR_PORTE = 2.05;
  const cote = (LARGEUR - LARGEUR_PORTE) / 2;
  const murNord = new THREE.Group();
  murNord.add(
    boite(cote, HAUTEUR, 0.1, M.mur, -(LARGEUR_PORTE / 2 + cote / 2), HAUTEUR / 2, NORD - 0.05),
    boite(cote, HAUTEUR, 0.1, M.mur, LARGEUR_PORTE / 2 + cote / 2, HAUTEUR / 2, NORD - 0.05),
    boite(LARGEUR_PORTE, HAUTEUR - HAUTEUR_PORTE, 0.1, M.mur, 0, (HAUTEUR + HAUTEUR_PORTE) / 2, NORD - 0.05),
  );
  const couloir = new THREE.Group();
  const Z_FOND = NORD - 2.4;
  couloir.add(
    boite(1.7, 0.1, 2.3, M.sol, 0, -0.05, NORD - 1.25),
    boite(1.7, 0.1, 2.3, M.plafond, 0, HAUTEUR + 0.05, NORD - 1.25),
    boite(0.1, HAUTEUR, 2.3, M.mur, -0.9, HAUTEUR / 2, NORD - 1.25),
    boite(0.1, HAUTEUR, 2.3, M.mur, 0.9, HAUTEUR / 2, NORD - 1.25),
    boite(1.9, HAUTEUR, 0.1, M.mur, 0, HAUTEUR / 2, Z_FOND - 0.05),
  );
  // Au bout du couloir, deux portes : chacune porte son nom sur une plaque. Celle de droite est condamnée.
  const portesSuivantes: PorteSuivante[] = [
    { id: 'auvernier', nom: 'Auvernier', niveau: 2 as number | null, x: -0.42 },
    { id: 'saviese', nom: 'Savièse', niveau: null, x: 0.42 },
  ].map(({ id, nom, niveau, x }) => {
    const porte = new THREE.Group();
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(0.46, 0.115),
      new THREE.MeshStandardMaterial({ map: textureTexte(nom, '#1d1608'), transparent: true, depthWrite: false, roughness: 0.7, metalness: 0.1 }),
    );
    plaque.position.set(0, 1.62, 0.062);
    porte.add(
      boite(0.66, 2.0, 0.05, M.bois, 0, 1.0, 0.025),
      boite(0.5, 0.62, 0.02, M.boisFonce, 0, 1.08, 0.055),
      boite(0.5, 0.62, 0.02, M.boisFonce, 0, 0.4, 0.055),
      boite(0.07, 2.08, 0.08, M.boisClair, -0.365, 1.04, 0.04),
      boite(0.07, 2.08, 0.08, M.boisClair, 0.365, 1.04, 0.04),
      boite(0.8, 0.08, 0.08, M.boisClair, 0, 2.08, 0.04),
      sphere(0.035, M.laiton, 0.24, 0.98, 0.09),
      boite(0.52, 0.15, 0.012, M.laiton, 0, 1.62, 0.055),
      plaque,
    );
    if (niveau === null) {
      // Condamnée : une barre de fer en travers, tenue par un gros cadenas.
      const barre = boite(0.82, 0.07, 0.03, M.fer, 0, 0.98, 0.1);
      barre.rotation.z = 0.12;
      const anse = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.009, 8, 18, Math.PI), M.fer);
      anse.position.set(0, 0.935, 0.125);
      porte.add(barre, boite(0.1, 0.09, 0.035, M.laitonSombre, 0, 0.89, 0.125), anse);
    }
    porte.position.set(x, 0, Z_FOND);
    porte.userData.porteSuivante = id;
    couloir.add(porte);
    return { id, nom, objet: porte, niveau };
  });
  couloir.traverse((o) => (o.castShadow = false));
  const lampeSortie = new THREE.PointLight(0xffe2b0, 0, 7, 1.4);
  lampeSortie.position.set(0, 1.9, NORD - 1.3);
  groupe.add(couloir, lampeSortie);
  const murSud = boite(LARGEUR, HAUTEUR, 0.1, M.mur, 0, HAUTEUR / 2, SUD + 0.05);
  const murOuest = boite(0.1, HAUTEUR, PROFONDEUR, M.mur, OUEST - 0.05, HAUTEUR / 2, 0);
  const murEst = boite(0.1, HAUTEUR, PROFONDEUR, M.mur, EST + 0.05, HAUTEUR / 2, 0);
  groupe.add(sol, plafond, murNord, murSud, murOuest, murEst);
  // Plinthes, pour donner l'échelle
  groupe.add(
    boite(cote - 0.05, 0.12, 0.03, M.boisFonce, -(LARGEUR_PORTE / 2 + cote / 2 + 0.025), 0.06, NORD + 0.015),
    boite(cote - 0.05, 0.12, 0.03, M.boisFonce, LARGEUR_PORTE / 2 + cote / 2 + 0.025, 0.06, NORD + 0.015),
    boite(LARGEUR, 0.12, 0.03, M.boisFonce, 0, 0.06, SUD - 0.015),
    boite(0.03, 0.12, PROFONDEUR, M.boisFonce, OUEST + 0.015, 0.06, 0),
    boite(0.03, 0.12, PROFONDEUR, M.boisFonce, EST - 0.015, 0.06, 0),
  );

  // ---------- Fenêtre (mur ouest) : la faible lueur ----------
  const vitre = new THREE.MeshStandardMaterial({
    color: 0x1b2a40,
    emissive: 0x7f9fd0,
    emissiveIntensity: 0.9,
    roughness: 0.3,
  });
  const fenetre = new THREE.Group();
  fenetre.add(
    boite(0.04, 1.25, 0.95, vitre, 0, 0, 0),
    boite(0.08, 1.37, 0.07, M.boisFonce, 0.01, 0, -0.5),
    boite(0.08, 1.37, 0.07, M.boisFonce, 0.01, 0, 0.5),
    boite(0.08, 0.07, 1.07, M.boisFonce, 0.01, 0.65, 0),
    boite(0.08, 0.07, 1.07, M.boisFonce, 0.01, -0.65, 0),
    boite(0.06, 1.25, 0.035, M.boisFonce, 0.01, 0, 0),
    boite(0.06, 0.035, 0.95, M.boisFonce, 0.01, 0.1, 0),
  );
  fenetre.position.set(OUEST + 0.02, 1.6, -0.1);
  fenetre.traverse((o) => (o.castShadow = false));
  groupe.add(fenetre);

  // ---------- Portes ----------
  const porteEntree = new THREE.Group();
  porteEntree.add(
    boite(0.95, 2.05, 0.05, M.boisFonce, 0, 1.025, 0),
    boite(0.1, 2.15, 0.08, M.bois, -0.52, 1.075, 0),
    boite(0.1, 2.15, 0.08, M.bois, 0.52, 1.075, 0),
    boite(1.14, 0.1, 0.08, M.bois, 0, 2.15, 0),
    sphere(0.035, M.laitonSombre, -0.36, 1.0, -0.05),
  );
  porteEntree.position.set(0, 0, SUD - 0.03);
  groupe.add(porteEntree);
  meneA(porteEntree, 'A');

  // L'encadrement reste en place ; le battant tourne sur ses gonds (à gauche) et s'ouvre vers le couloir.
  const cadrePorte = new THREE.Group();
  cadrePorte.add(
    boite(0.1, 2.15, 0.08, M.boisClair, -0.52, 1.075, 0),
    boite(0.1, 2.15, 0.08, M.boisClair, 0.52, 1.075, 0),
    boite(1.14, 0.1, 0.08, M.boisClair, 0, 2.15, 0),
  );
  cadrePorte.position.set(0, 0, NORD + 0.03);
  const battant = new THREE.Group();
  battant.add(
    boite(LARGEUR_PORTE, HAUTEUR_PORTE, 0.05, M.bois, LARGEUR_PORTE / 2, HAUTEUR_PORTE / 2, 0),
    boite(0.7, 0.75, 0.02, M.boisFonce, LARGEUR_PORTE / 2, 1.5, 0.03),
    boite(0.7, 0.75, 0.02, M.boisFonce, LARGEUR_PORTE / 2, 0.55, 0.03),
  );
  battant.position.set(-LARGEUR_PORTE / 2, 0, NORD + 0.03);
  groupe.add(cadrePorte, battant);
  meneA(cadrePorte, 'G');
  meneA(battant, 'G');

  const X_SERRURE = 0.34;
  const serrure = new THREE.Group();
  const poignee = sphere(0.04, M.laiton, 0, 0.13, 0.05);
  const tigePoignee = cylindre(0.012, 0.06, M.laiton, 'z');
  tigePoignee.position.set(0, 0.13, 0.02);
  const trou = boite(0.016, 0.05, 0.005, M.noir, 0, -0.03, 0.014);
  const trouRond = cylindre(0.014, 0.005, M.noir, 'z');
  trouRond.position.set(0, 0, 0.014);
  serrure.add(boite(0.09, 0.26, 0.02, M.laiton, 0, 0.04, 0), poignee, tigePoignee, trou, trouRond);
  // La clé, cachée tant qu'on ne l'a pas mise ; elle tourne dans la serrure.
  const cleSerrure = new THREE.Group();
  const cleDansSerrure = formeCle();
  cleDansSerrure.rotation.y = Math.PI / 2; // la tige s'enfonce dans la porte, l'anneau reste dehors
  cleDansSerrure.position.z = 0.04;
  cleDansSerrure.scale.setScalar(1.35);
  const zoneCle = zoneDeTouche(0.12, 0.12, 0.12);
  zoneCle.position.z = 0.06;
  cleSerrure.add(cleDansSerrure, zoneCle);
  cleSerrure.position.set(0, 0, 0.014);
  cleSerrure.visible = false;
  serrure.add(cleSerrure);
  serrure.position.set(X_SERRURE + LARGEUR_PORTE / 2, 0.98, 0.04);
  battant.add(serrure);
  const zoneSerrure = zoneDeTouche(0.3, 0.5, 0.25);
  zoneSerrure.position.set(0, 0.05, 0.05);
  serrure.add(zoneSerrure);
  piece(
    {
      type: 'bascule',
      id: 'cle-serrure',
      proprietaire: 'serrure',
      objet: cleSerrure,
      axe: 'z',
      angles: [0, -Math.PI / 2],
      etat: false,
      valeur: 0,
      disponible: () => clePosee && !sortieOuverte,
      surBascule: (etat, moteur) => {
        if (!etat) return;
        sortieOuverte = true;
        moteur.message('La clé tourne. La porte s\'ouvre…');
        moteur.son('serrure');
        moteur.son('porte', 0.55);
        moteur.finir();
      },
    },
    zoneCle,
  );
  interactif(
    'serrure',
    'Serrure de la porte du fond',
    'G',
    serrure,
    zoneSerrure,
    // Un peu de biais, pour bien voir la clé une fois qu'elle est dans la serrure.
    vue([X_SERRURE, 1.0, NORD + 0.07], 0.7, 28, 82, { azimutLibre: 40, hauteurMin: 60, hauteurMax: 100 }),
    () => (clePosee ? 'Appuie sur la clé pour la tourner.' : 'Cette serrure attend sa clé.'),
  );
  utilisations.push({
    article: 'cle',
    sur: 'serrure',
    effet: (moteur) => {
      clePosee = true;
      cleSerrure.visible = true;
      moteur.message('La clé entre dans la serrure. Appuie dessus pour la tourner.');
    },
  });

  // ---------- Table centrale et lampe ----------
  const table = new THREE.Group();
  table.add(boite(1.05, 0.06, 0.72, M.bois, 0, 0.75, 0));
  for (const [x, z] of [
    [-0.46, -0.3],
    [0.46, -0.3],
    [-0.46, 0.3],
    [0.46, 0.3],
  ]) {
    table.add(boite(0.07, 0.72, 0.07, M.boisFonce, x, 0.36, z));
  }
  groupe.add(table);
  meneA(table, 'E');

  const abatJour = new THREE.Mesh(
    new THREE.ConeGeometry(0.26, 0.2, 28, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x2c2f2c, roughness: 0.6, metalness: 0.6, side: THREE.DoubleSide }),
  );
  abatJour.position.set(0, 2.0, 0);
  const matAmpoule = new THREE.MeshStandardMaterial({ color: 0x2a2620, emissive: 0xffd9a0, emissiveIntensity: 0 });
  const ampoule = sphere(0.045, matAmpoule, 0, 1.93, 0);
  ampoule.castShadow = false;
  const fil = cylindre(0.006, HAUTEUR - 2.1, M.noir);
  fil.position.set(0, (HAUTEUR + 2.1) / 2, 0);
  fil.castShadow = false;
  abatJour.castShadow = false;
  groupe.add(abatJour, ampoule, fil);

  // ---------- Le coffret (boîte simple, forme « coffre allongé ») ----------
  // Face avant vers +z (côté joueur) : le cadran. Tiroir à droite (+x), engrenages à
  // l'arrière (-z), manivelle à gauche (-x), couvercle articulé à l'arrière.
  const coffret = new THREE.Group();
  const matCorps = matiere(0x7a6130, 0.55, 0.55);
  const yCoffret = 0.78;
  /** Le coffret est construit à ces mesures, puis grossi d'un bloc pour que le cadran se lise bien. */
  const ECHELLE_COFFRET = 1.3;
  coffret.add(
    // Un bloc plein jusqu'au double fond, puis quatre parois autour du compartiment du haut.
    boite(0.44, 0.115, 0.28, matCorps, 0, 0.0575, 0),
    boite(0.44, 0.045, 0.012, matCorps, 0, 0.1375, 0.134),
    boite(0.44, 0.045, 0.012, matCorps, 0, 0.1375, -0.134),
    boite(0.012, 0.045, 0.256, matCorps, -0.214, 0.1375, 0),
    boite(0.012, 0.045, 0.256, matCorps, 0.214, 0.1375, 0),
    boite(0.416, 0.004, 0.256, M.tissuRouge, 0, 0.117, 0), // velours du compartiment
  );
  for (const x of [-0.215, 0.215]) {
    for (const z of [-0.135, 0.135]) {
      coffret.add(boite(0.025, 0.16, 0.025, M.laiton, x, 0.08, z)); // cornières
    }
  }
  // Le couvercle tourne autour de son bord arrière.
  const couvercle = new THREE.Group();
  couvercle.add(boite(0.455, 0.045, 0.295, M.laitonSombre, 0, 0.0225, 0.1475), boite(0.1, 0.012, 0.03, M.laiton, 0, 0.051, 0.1475));
  couvercle.position.set(0, 0.16, -0.1475);
  coffret.add(couvercle);

  // Face avant : cadran à trois anneaux gravés de symboles, sous un repère.
  const Y_CADRAN = 0.078;
  const anneaux: Array<[number, THREE.Material, number, number, number]> = [
    // rayon, matière, épaisseur, rayon des symboles et leur taille (fractions du rayon)
    [0.07, M.laitonSombre, 0.01, 0.857, 0.25],
    [0.05, M.laiton, 0.016, 0.8, 0.33],
    [0.03, matiere(0xe3c77a, 0.3, 0.9), 0.022, 0.64, 0.46],
  ];
  const piecesAnneaux = anneaux.map(([rayon, mat, epaisseur, rayonSymboles, taille], i) => {
    const anneau = new THREE.Group();
    const disque = cylindre(rayon, epaisseur, mat, 'z', 48);
    const gravure = new THREE.Mesh(
      new THREE.CircleGeometry(rayon, 48),
      new THREE.MeshStandardMaterial({
        map: textureAnneau(CADRAN[i].symboles, rayonSymboles, taille, '#1d1608'),
        transparent: true,
        depthWrite: false,
        roughness: 0.7,
        metalness: 0.1,
      }),
    );
    gravure.position.z = epaisseur / 2 + 0.0006;
    anneau.add(disque, gravure);
    if (i === 2) {
      const bouton = cylindre(0.007, 0.006, M.laitonSombre, 'z', 16);
      bouton.position.z = epaisseur / 2 + 0.003;
      anneau.add(bouton);
    }
    anneau.position.set(0, Y_CADRAN, 0.14 + epaisseur / 2);
    coffret.add(anneau);
    return piece({
      type: 'rotatif',
      id: `anneau-${i + 1}`,
      proprietaire: 'coffret',
      objet: anneau,
      axe: 'z',
      crans: CADRAN[i].symboles.length,
      cran: 0,
      angle: 0,
      angleCible: 0,
      disponible: () => eclaire && !cadranResolu,
      refus: () => (eclaire ? null : TROP_SOMBRE),
      surCran: (_cran, moteur) => verifierCadran(moteur),
    });
  });
  function verifierCadran(moteur: Moteur): void {
    if (cadranResolu || !piecesAnneaux.every((a, i) => a.cran === CADRAN[i].cible)) return;
    cadranResolu = true;
    moteur.declic('fort');
    moteur.son('reussite', 0.2);
    // Le petit tiroir du côté droit sort tout seul (demande de Mauro) : pas besoin d'aller le chercher.
    glissiereCoffret.cible = 1;
    moteur.son('tiroir', 0.35);
    moteur.message('Clic ! Un petit tiroir s\'ouvre tout seul sur le côté droit du coffret.');
    moteur.rafraichir();
  }
  // Le repère : une petite pointe au-dessus du cadran.
  const repere = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.012, 3), M.noir);
  repere.rotation.x = Math.PI;
  repere.position.set(0, 0.1545, 0.143);
  coffret.add(repere);

  // Face droite : un petit tiroir, verrouillé tant que le cadran n'est pas réglé ; il s'ouvre tout seul quand il l'est.
  const tiroirCoffret = new THREE.Group();
  tiroirCoffret.add(
    boite(0.012, 0.07, 0.17, M.laiton, 0, 0, 0),
    sphere(0.012, M.laitonSombre, 0.014, 0, 0),
    boite(0.13, 0.006, 0.15, M.boisFonce, -0.071, -0.03, 0),
    boite(0.13, 0.05, 0.006, M.bois, -0.071, -0.008, -0.075),
    boite(0.13, 0.05, 0.006, M.bois, -0.071, -0.008, 0.075),
    boite(0.006, 0.05, 0.15, M.bois, -0.134, -0.008, 0),
  );
  const posTiroirCoffret = new THREE.Vector3(0.226, 0.06, 0);
  tiroirCoffret.position.copy(posTiroirCoffret);
  const zoneTiroirCoffret = zoneDeTouche(0.06, 0.1, 0.2);
  zoneTiroirCoffret.position.set(0.01, 0, 0);
  tiroirCoffret.add(zoneTiroirCoffret);
  const petitEngrenage = formePetitEngrenage();
  // Debout contre le fond, un peu couché : on le voit par-dessus la façade du tiroir.
  petitEngrenage.quaternion.setFromEuler(new THREE.Euler(0, Math.PI / 2, 0.45, 'ZYX'));
  petitEngrenage.position.set(-0.08, -0.001, 0);
  const zonePetit = zoneDeTouche(0.09, 0.09, 0.05);
  petitEngrenage.add(zonePetit);
  tiroirCoffret.add(petitEngrenage);
  coffret.add(tiroirCoffret);
  const glissiereCoffret = piece(
    {
      type: 'glissiere',
      id: 'tiroir-coffret',
      proprietaire: 'coffret',
      objet: tiroirCoffret,
      axe: new THREE.Vector3(1, 0, 0),
      course: 0.105,
      fermee: posTiroirCoffret.clone(),
      ouverture: 0,
      cible: 0,
      disponible: () => eclaire && cadranResolu,
      refus: () => (eclaire ? 'Ce petit tiroir est verrouillé.' : TROP_SOMBRE),
    },
    zoneTiroirCoffret,
  );
  const prisePetit = piece({
    type: 'ramassable',
    id: 'petit-engrenage',
    proprietaire: 'coffret',
    objet: petitEngrenage,
    nom: 'Petit engrenage',
    article: 'petit-engrenage',
    pris: false,
    disponible: () => eclaire && glissiereCoffret.ouverture > 0.8,
    refus: () => (eclaire ? null : TROP_SOMBRE),
  });

  // Face arrière : une platine, une roue déjà en place, et deux axes vides (un fin, un gros).
  const X_PETIT = -0.1;
  const X_FIXE = -0.049;
  const X_GRAND = 0.028;
  const Y_ROUES = 0.08;
  coffret.add(boite(0.36, 0.14, 0.008, M.laitonSombre, 0, Y_ROUES, -0.144));
  const axeFin = cylindre(0.0042, 0.03, M.fer, 'z', 12);
  axeFin.position.set(X_PETIT, Y_ROUES, -0.16);
  const axeGros = cylindre(0.009, 0.03, M.fer, 'z', 16);
  axeGros.position.set(X_GRAND, Y_ROUES, -0.16);
  const axeFixe = cylindre(0.0042, 0.03, M.fer, 'z', 12);
  axeFixe.position.set(X_FIXE, Y_ROUES, -0.16);
  const roueFixe = formePetitEngrenage();
  roueFixe.position.set(X_FIXE, Y_ROUES, -0.155);
  const rouePetite = formePetitEngrenage();
  rouePetite.position.set(X_PETIT, Y_ROUES, -0.155);
  rouePetite.visible = false;
  const roueGrande = formeGrandEngrenage();
  roueGrande.position.set(X_GRAND, Y_ROUES, -0.158);
  roueGrande.visible = false;
  coffret.add(axeFin, axeGros, axeFixe, roueFixe, rouePetite, roueGrande);

  // Face gauche : la manivelle. Elle n'entraîne rien tant qu'il manque des roues.
  const manivelle = new THREE.Group();
  const moyeu = cylindre(0.022, 0.014, M.laiton, 'x');
  const bras = boite(0.008, 0.07, 0.016, M.laiton, -0.009, 0.035, 0);
  const manche = cylindre(0.009, 0.04, M.boisFonce, 'x');
  manche.position.set(-0.033, 0.065, 0);
  const zoneManivelle = zoneDeTouche(0.08, 0.2, 0.2);
  zoneManivelle.position.set(-0.03, 0, 0);
  manivelle.add(moyeu, bras, manche, zoneManivelle);
  manivelle.position.set(-0.229, 0.08, 0);
  coffret.add(manivelle);
  const pieceManivelle = piece(
    {
      type: 'rotatif',
      id: 'manivelle',
      proprietaire: 'coffret',
      objet: manivelle,
      axe: 'x',
      crans: 4,
      cran: 0,
      angle: 0,
      angleCible: 0,
      disponible: () => eclaire && petitPose && grandPose && progression < 1,
      refus: () => {
        if (!eclaire) return TROP_SOMBRE;
        return progression >= 1 ? null : 'La manivelle tourne dans le vide : il manque des roues au mécanisme, à l\'arrière.';
      },
    },
    zoneManivelle,
  );

  // Dans le compartiment du haut : la clé.
  const cle = formeCle();
  cle.rotation.x = -Math.PI / 2;
  cle.rotation.z = 0.5;
  cle.position.set(0.02, 0.124, 0.01);
  const zoneCleCoffret = zoneDeTouche(0.14, 0.1, 0.05);
  cle.add(zoneCleCoffret);
  coffret.add(cle);
  const priseCle = piece({
    type: 'ramassable',
    id: 'cle',
    proprietaire: 'coffret',
    objet: cle,
    nom: 'Clé',
    article: 'cle',
    pris: false,
    disponible: () => eclaire && progression >= 1,
    refus: () => (eclaire ? null : TROP_SOMBRE),
  });

  coffret.position.set(0, yCoffret, 0);
  coffret.scale.setScalar(ECHELLE_COFFRET);
  const zoneCoffret = zoneDeTouche(0.56 * ECHELLE_COFFRET, 0.34 * ECHELLE_COFFRET, 0.4 * ECHELLE_COFFRET);
  zoneCoffret.position.set(0, yCoffret + 0.12 * ECHELLE_COFFRET, 0);
  const objetCoffret = interactif(
    'coffret',
    'Coffret',
    'E',
    coffret,
    zoneCoffret,
    vue([0, yCoffret + 0.09 * ECHELLE_COFFRET, 0], 0.88, 0, 62, { azimutLibre: 180, hauteurMin: 12, hauteurMax: 88, distanceMin: 0.36, glissement: 0.2 }),
    () => {
      if (!eclaire) return TROP_SOMBRE;
      if (!cadranResolu) return 'Les anneaux du cadran tournent : appuie dessus, ou fais-les tourner du doigt.';
      if (glissiereCoffret.ouverture > 0.8 && !prisePetit.pris) return 'Appuie sur le petit engrenage pour le prendre.';
      if (petitPose && grandPose && progression < 1) return 'Fais tourner la manivelle : appuie dessus, ou tourne-la du doigt.';
      if (progression >= 1 && !priseCle.pris) return 'Appuie sur la clé pour la prendre.';
      return null;
    },
  );
  objetCoffret.surZoom = (moteur) => {
    if (!cadranResolu) moteur.noter('cadran');
  };
  /** Les roues se posent à l'arrière du coffret : il faut être de ce côté-là. */
  const derriereLeCoffret = (moteur: Moteur): string | null => {
    if (!eclaire) return TROP_SOMBRE;
    return Math.abs(moteur.azimutDe('coffret')) > 110 ? null : 'Rien ne peut recevoir cette roue de ce côté du coffret. Fais-en le tour.';
  };
  const roueComplete = (moteur: Moteur): void => {
    if (petitPose && grandPose) moteur.message('Les roues s\'emboîtent. Il ne reste qu\'à tourner la manivelle, sur le côté.');
  };
  utilisations.push(
    {
      article: 'petit-engrenage',
      sur: 'coffret',
      refus: derriereLeCoffret,
      effet: (moteur) => {
        petitPose = true;
        rouePetite.visible = true;
        moteur.message('Le petit engrenage se glisse sur l\'axe fin.');
        roueComplete(moteur);
      },
    },
    {
      article: 'grand-engrenage',
      sur: 'coffret',
      refus: derriereLeCoffret,
      effet: (moteur) => {
        grandPose = true;
        roueGrande.visible = true;
        moteur.message('Le grand engrenage se pose sur le gros axe.');
        roueComplete(moteur);
      },
    },
  );

  // ---------- Bureau (angle sud-ouest), tiroir et tasse ----------
  const bureau = new THREE.Group();
  const xBureau = OUEST + 0.36;
  const zBureau = 1.6;
  bureau.add(
    boite(0.62, 0.05, 1.3, M.boisClair, xBureau, 0.775, zBureau),
    boite(0.56, 0.6, 1.2, M.bois, xBureau, 0.45, zBureau),
    boite(0.5, 0.15, 1.1, M.boisFonce, xBureau, 0.075, zBureau),
    boite(0.015, 0.36, 0.52, M.boisFonce, xBureau + 0.283, 0.36, zBureau - 0.29),
    boite(0.015, 0.36, 0.52, M.boisFonce, xBureau + 0.283, 0.36, zBureau + 0.29),
  );
  const bougieBureau = formeBougie();
  bougieBureau.position.set(xBureau - 0.12, 0.8, zBureau + 0.42);
  const cristalBureau = formeCristal();
  cristalBureau.position.set(xBureau + 0.08, 0.8, zBureau + 0.1);
  bureau.add(bougieBureau, cristalBureau);
  groupe.add(bureau);
  meneA(bureau, 'B');

  // Le tiroir : une vraie caisse qui coulisse vers la pièce (+x), la poignée en bois dedans.
  const tiroir = new THREE.Group();
  tiroir.add(
    boite(0.03, 0.14, 1.08, M.boisClair, 0, 0, 0),
    sphere(0.02, M.laiton, 0.03, 0, -0.25),
    sphere(0.02, M.laiton, 0.03, 0, 0.25),
    boite(0.46, 0.01, 1.02, M.boisFonce, -0.245, -0.06, 0), // fond
    boite(0.46, 0.1, 0.012, M.bois, -0.245, -0.01, -0.514),
    boite(0.46, 0.1, 0.012, M.bois, -0.245, -0.01, 0.514),
    boite(0.012, 0.1, 1.02, M.bois, -0.474, -0.01, 0),
    boite(0.3, 0.004, 0.24, M.papier, -0.19, -0.053, 0.3), // une vieille feuille, pour le décor
  );
  const posTiroir = new THREE.Vector3(xBureau + 0.29, 0.66, zBureau);
  tiroir.position.copy(posTiroir);
  const zoneTiroir = zoneDeTouche(0.16, 0.22, 1.12);
  zoneTiroir.position.set(0.02, 0, 0);
  tiroir.add(zoneTiroir);

  const poigneeBois = formePoignee();
  poigneeBois.position.set(-0.13, -0.031, -0.2);
  poigneeBois.rotation.y = 0.9;
  const zonePoignee = zoneDeTouche(0.17, 0.1, 0.17);
  poigneeBois.add(zonePoignee);
  tiroir.add(poigneeBois);

  const glissiereTiroir = piece(
    {
      type: 'glissiere',
      id: 'tiroir-bureau',
      proprietaire: 'tiroir',
      objet: tiroir,
      axe: new THREE.Vector3(1, 0, 0),
      course: 0.34,
      fermee: posTiroir.clone(),
      ouverture: 0,
      cible: 0,
    },
    zoneTiroir,
  );
  const prisePoignee = piece({
    type: 'ramassable',
    id: 'poignee',
    proprietaire: 'tiroir',
    objet: poigneeBois,
    nom: 'Poignée en bois',
    article: 'poignee',
    pris: false,
    disponible: () => glissiereTiroir.ouverture > 0.8,
  });
  interactif(
    'tiroir',
    'Tiroir du bureau',
    'B',
    tiroir,
    zoneTiroir,
    vue([xBureau + 0.36, 0.66, zBureau], 0.95, 90, 42, { hauteurMin: 18, hauteurMax: 80 }),
    () => {
      if (glissiereTiroir.cible < 0.5) return "Appuie sur le tiroir, ou tire-le vers toi, pour l'ouvrir.";
      if (!prisePoignee.pris) return 'Appuie sur la poignée en bois pour la prendre.';
      return null;
    },
  );

  const tasse = new THREE.Group();
  const profil = [
    new THREE.Vector2(0.0, 0.004),
    new THREE.Vector2(0.03, 0.004),
    new THREE.Vector2(0.038, 0.075),
    new THREE.Vector2(0.042, 0.075),
    new THREE.Vector2(0.034, 0.0),
    new THREE.Vector2(0.0, 0.0),
  ];
  const matTasse = M.porcelaine.clone();
  matTasse.side = THREE.DoubleSide;
  const corpsTasse = new THREE.Mesh(new THREE.LatheGeometry(profil, 28), matTasse);
  corpsTasse.castShadow = true;
  corpsTasse.receiveShadow = true;
  const anse = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.005, 8, 18), M.porcelaine);
  anse.position.set(0.048, 0.04, 0);
  const fondTasse = new THREE.Mesh(
    new THREE.CircleGeometry(0.029, 28),
    new THREE.MeshStandardMaterial({ map: textureSymbole('lune', '#e8e2d2', '#2b3a55'), roughness: 0.4 }),
  );
  fondTasse.rotation.x = -Math.PI / 2;
  fondTasse.position.y = 0.0055;
  tasse.add(corpsTasse, anse, fondTasse);
  const posTasse: [number, number, number] = [xBureau + 0.05, 0.8, zBureau - 0.35];
  tasse.position.set(...posTasse);
  const zoneTasse = zoneDeTouche(0.2, 0.2, 0.2);
  zoneTasse.position.set(posTasse[0], posTasse[1] + 0.06, posTasse[2]);
  interactif(
    'tasse',
    'Tasse',
    'B',
    tasse,
    zoneTasse,
    vue([posTasse[0], posTasse[1] + 0.03, posTasse[2]], 0.42, 90, 50, {
      azimutLibre: 110,
      hauteurMin: 2,
      hauteurMax: 85,
      distanceMin: 0.2,
    }),
    () => 'Appuie sur la tasse pour la prendre en main.',
  );
  piece({ type: 'ramassable', id: 'tasse-en-main', proprietaire: 'tasse', objet: tasse, nom: 'Tasse', pris: false }, zoneTasse);

  // ---------- Étagère (angle nord-ouest), tige et peluche ----------
  const etagere = new THREE.Group();
  const xEtagere = -2.1;
  const zEtagere = NORD + 0.17;
  etagere.add(
    boite(0.04, 1.95, 0.3, M.boisFonce, xEtagere - 0.65, 0.975, zEtagere),
    boite(0.04, 1.95, 0.3, M.boisFonce, xEtagere + 0.65, 0.975, zEtagere),
    boite(1.3, 1.95, 0.02, M.boisFonce, xEtagere, 0.975, zEtagere - 0.14),
  );
  for (const y of [0.1, 0.5, 0.95, 1.4, 1.93]) {
    etagere.add(boite(1.3, 0.035, 0.3, M.bois, xEtagere, y, zEtagere));
  }
  // Quelques livres et bocaux pour le décor
  const reliures = [M.reliure1, M.reliure2, M.reliure3, M.reliure2, M.reliure1, M.reliure3];
  reliures.forEach((mat, i) => {
    const h = 0.26 + (i % 3) * 0.03;
    etagere.add(boite(0.05, h, 0.2, mat, xEtagere - 0.55 + i * 0.06, 1.42 + h / 2, zEtagere));
  });
  reliures.slice(0, 4).forEach((mat, i) => {
    const h = 0.24 + (i % 2) * 0.04;
    etagere.add(boite(0.055, h, 0.2, mat, xEtagere + 0.3 + i * 0.065, 0.52 + h / 2, zEtagere));
  });
  const bocal = formeBocal();
  bocal.position.set(xEtagere + 0.35, 1.4175, zEtagere);
  const bougieBasse = formeBougie();
  bougieBasse.position.set(xEtagere - 0.08, 0.5175, zEtagere);
  const bougieHaute = formeBougie();
  bougieHaute.position.set(xEtagere + 0.08, 1.4175, zEtagere);
  const cristalEtagere = formeCristal();
  cristalEtagere.position.set(xEtagere - 0.03, 0.9675, zEtagere - 0.02);
  etagere.add(bocal, bougieBasse, bougieHaute, cristalEtagere, boite(0.2, 0.12, 0.2, M.boisClair, xEtagere - 0.35, 0.58, zEtagere));
  groupe.add(etagere);
  meneA(etagere, 'C');

  const tige = formeTige();
  const posTige: [number, number, number] = [xEtagere - 0.35, 0.978, zEtagere + 0.05];
  tige.position.set(...posTige);
  tige.rotation.y = 0.25;
  const zoneTige = zoneDeTouche(0.34, 0.16, 0.24);
  zoneTige.position.set(posTige[0], posTige[1] + 0.04, posTige[2]);
  interactif(
    'tige',
    'Tige en laiton',
    'C',
    tige,
    zoneTige,
    vue([posTige[0], posTige[1], posTige[2]], 0.5, 0, 60, { azimutLibre: 60, hauteurMin: 25, hauteurMax: 85 }),
    () => 'Appuie sur la tige pour la prendre.',
  );
  piece({ type: 'ramassable', id: 'tige', proprietaire: 'tige', objet: tige, nom: 'Tige en laiton', article: 'tige', pris: false }, zoneTige);

  const peluche = new THREE.Group();
  const tshirt = cylindre(0.062, 0.085, M.tissuRouge, 'y', 20);
  tshirt.position.y = 0.075;
  const etoile = new THREE.Mesh(
    new THREE.PlaneGeometry(0.06, 0.06),
    new THREE.MeshStandardMaterial({ map: textureSymbole('etoile', '#a8483a', '#f1e3b0'), roughness: 0.9 }),
  );
  etoile.position.set(0, 0.078, 0.0635);
  peluche.add(
    sphere(0.06, M.peluche, 0, 0.05, 0),
    tshirt,
    etoile,
    sphere(0.05, M.peluche, 0, 0.165, 0),
    sphere(0.02, M.peluche, -0.04, 0.205, 0),
    sphere(0.02, M.peluche, 0.04, 0.205, 0),
    sphere(0.018, M.papier, 0, 0.155, 0.042),
    sphere(0.006, M.noir, -0.018, 0.178, 0.044),
    sphere(0.006, M.noir, 0.018, 0.178, 0.044),
    sphere(0.025, M.peluche, -0.075, 0.08, 0.01),
    sphere(0.025, M.peluche, 0.075, 0.08, 0.01),
    sphere(0.028, M.peluche, -0.04, 0.012, 0.05),
    sphere(0.028, M.peluche, 0.04, 0.012, 0.05),
  );
  const posPeluche: [number, number, number] = [xEtagere + 0.25, 0.975, zEtagere + 0.02];
  peluche.position.set(...posPeluche);
  const zonePeluche = zoneDeTouche(0.26, 0.32, 0.26);
  zonePeluche.position.set(posPeluche[0], posPeluche[1] + 0.12, posPeluche[2] + 0.02);
  interactif(
    'peluche',
    'Peluche',
    'C',
    peluche,
    zonePeluche,
    vue([posPeluche[0], posPeluche[1] + 0.1, posPeluche[2]], 0.5, 0, 78, { azimutLibre: 75, hauteurMin: 40, hauteurMax: 100 }),
    () => 'Appuie sur la peluche pour la prendre en main.',
  ).surZoom = (moteur) => moteur.noter('etoile');
  piece(
    {
      type: 'ramassable',
      id: 'peluche-en-main',
      proprietaire: 'peluche',
      objet: peluche,
      nom: 'Peluche',
      pris: false,
      surPrise: (moteur) => moteur.noter('etoile'),
    },
    zonePeluche,
  );

  // ---------- Vitrine (mur est, vers le fond) ----------
  const vitrine = new THREE.Group();
  const xVitrine = EST - 0.26;
  const zVitrine = -1.25;
  const verre = new THREE.MeshStandardMaterial({ color: 0x9fc4c0, roughness: 0.08, transparent: true, opacity: 0.16, depthWrite: false });
  vitrine.add(
    boite(0.46, 0.55, 1.1, M.boisFonce, xVitrine, 0.275, zVitrine),
    boite(0.46, 0.05, 1.1, M.boisFonce, xVitrine, 1.925, zVitrine),
    boite(0.42, 0.025, 1.04, M.bois, xVitrine, 1.2, zVitrine),
    boite(0.02, 1.35, 1.1, M.boisFonce, xVitrine + 0.22, 1.225, zVitrine),
  );
  for (const z of [-0.53, 0.53]) {
    for (const x of [-0.21, 0.21]) {
      vitrine.add(boite(0.04, 1.35, 0.04, M.boisFonce, xVitrine + x, 1.225, zVitrine + z));
    }
  }
  // La porte vitrée tourne sur ses gonds (côté fond de la pièce) et s'ouvre vers la pièce.
  const porteVitrine = new THREE.Group();
  const vitreAvant = boite(0.008, 1.33, 1.02, verre, 0, 0, 0.51);
  vitreAvant.castShadow = false;
  porteVitrine.add(vitreAvant, boite(0.014, 0.06, 0.03, M.laiton, -0.008, -0.175, 0.985));
  porteVitrine.position.set(xVitrine - 0.225, 1.225, zVitrine - 0.51);
  vitrine.add(porteVitrine);
  const poserVitrine = (): void => {
    porteVitrine.rotation.y = -adoucir(ouvertureVitrine) * 1.5;
  };
  // Curiosités
  const cristal = formeCristal();
  cristal.position.set(xVitrine, 1.2125, zVitrine - 0.3);
  const globe = sphere(0.075, matiere(0x3f6a6a, 0.6), xVitrine, 0.7, zVitrine + 0.28);
  const piedGlobe = cylindre(0.03, 0.06, M.laitonSombre);
  piedGlobe.position.set(xVitrine, 0.6, zVitrine + 0.28);
  const bougieVitrine = formeBougie();
  bougieVitrine.position.set(xVitrine, 0.5775, zVitrine - 0.3);
  const bocalVitrine = formeBocal();
  bocalVitrine.position.set(xVitrine, 0.5775, zVitrine + 0.02);
  vitrine.add(cristal, globe, piedGlobe, bougieVitrine, bocalVitrine, boite(0.42, 0.025, 1.04, M.bois, xVitrine, 0.565, zVitrine));

  // La boîte à molettes, sur la tablette du milieu : le grand engrenage est enfermé dedans.
  // Construite face vers +z, puis tournée vers la pièce. Trois molettes sur la façade ; le
  // couvercle tourne autour de son bord arrière.
  const boiteVitrine = new THREE.Group();
  const matBoite = matiere(0x4f3320, 0.7);
  boiteVitrine.add(
    boite(0.34, 0.115, 0.2, matBoite, 0, 0.0575, 0),
    boite(0.34, 0.06, 0.012, matBoite, 0, 0.145, 0.094),
    boite(0.34, 0.06, 0.012, matBoite, 0, 0.145, -0.094),
    boite(0.012, 0.06, 0.176, matBoite, -0.164, 0.145, 0),
    boite(0.012, 0.06, 0.176, matBoite, 0.164, 0.145, 0),
    boite(0.316, 0.004, 0.176, M.tissuRouge, 0, 0.117, 0),
  );
  for (const x of [-0.166, 0.166]) {
    for (const z of [-0.096, 0.096]) boiteVitrine.add(boite(0.022, 0.176, 0.022, M.laiton, x, 0.088, z));
  }
  const couvercleBoite = new THREE.Group();
  couvercleBoite.add(boite(0.352, 0.016, 0.212, M.laitonSombre, 0, 0.008, 0.105), boite(0.08, 0.01, 0.024, M.laiton, 0, 0.02, 0.19));
  couvercleBoite.position.set(0, 0.175, -0.103);
  boiteVitrine.add(couvercleBoite);
  const poserBoite = (): void => {
    couvercleBoite.rotation.x = -adoucir(ouvertureBoite) * 1.25;
  };
  const Y_MOLETTES = 0.058;
  const piecesMolettes = MOLETTES.map((molette, i) => {
    const x = (i - 1) * 0.105;
    const roue = new THREE.Group();
    const gravure = new THREE.Mesh(
      new THREE.CircleGeometry(0.042, 40),
      new THREE.MeshStandardMaterial({
        map: textureAnneau(POINTS, 0.62, 0.44, '#1d1608'),
        transparent: true,
        depthWrite: false,
        roughness: 0.7,
        metalness: 0.1,
      }),
    );
    gravure.position.z = 0.0066;
    const bouton = cylindre(0.008, 0.008, M.laitonSombre, 'z', 16);
    bouton.position.z = 0.01;
    roue.add(cylindre(0.042, 0.012, M.laiton, 'z', 40), gravure, bouton);
    roue.position.set(x, Y_MOLETTES, 0.106);
    // Le repère : une petite pointe au-dessus de la molette.
    const pointe = new THREE.Mesh(new THREE.ConeGeometry(0.007, 0.011, 3), M.noir);
    pointe.rotation.x = Math.PI;
    pointe.position.set(x, Y_MOLETTES + 0.05, 0.103);
    // Le dessin gravé sur une plaquette : ce qu'il faut compter.
    const dessin = new THREE.Mesh(
      new THREE.PlaneGeometry(0.038, 0.038),
      new THREE.MeshStandardMaterial({
        map: new THREE.CanvasTexture(dessinSymbole(molette.dessin, '#1d1608')),
        transparent: true,
        depthWrite: false,
        roughness: 0.7,
        metalness: 0.1,
      }),
    );
    (dessin.material.map as THREE.Texture).colorSpace = THREE.SRGBColorSpace;
    dessin.position.set(x, 0.143, 0.1026);
    boiteVitrine.add(roue, pointe, boite(0.05, 0.05, 0.004, M.laiton, x, 0.143, 0.1005), dessin);
    return piece({
      type: 'rotatif',
      id: `molette-${i + 1}`,
      proprietaire: 'boite',
      objet: roue,
      axe: 'z',
      crans: POINTS.length,
      cran: 0,
      angle: 0,
      angleCible: 0,
      disponible: () => !boiteOuverte,
      surCran: (_cran, moteur) => verifierBoite(moteur),
    });
  });
  function verifierBoite(moteur: Moteur): void {
    if (boiteOuverte || !piecesMolettes.every((m, i) => m.cran === MOLETTES[i].nombre - 1)) return;
    boiteOuverte = true;
    moteur.declic('fort');
    moteur.son('reussite', 0.2);
    moteur.message('Clic ! Le couvercle de la boîte se soulève.');
    moteur.rafraichir();
  }
  const grandEngrenage = formeGrandEngrenage();
  grandEngrenage.rotation.x = -Math.PI / 2;
  grandEngrenage.position.set(0, 0.126, 0);
  const zoneGrand = zoneDeTouche(0.2, 0.2, 0.1);
  grandEngrenage.add(zoneGrand);
  boiteVitrine.add(grandEngrenage);
  const posBoite: [number, number, number] = [xVitrine - 0.03, 1.2125, zVitrine + 0.2];
  boiteVitrine.position.set(...posBoite);
  boiteVitrine.rotation.y = -Math.PI / 2;
  vitrine.add(boiteVitrine);
  // Le loquet : une barrette fixée au montant, rabattue sur la porte. On la soulève.
  const loquet = new THREE.Group();
  const zoneLoquet = zoneDeTouche(0.1, 0.2, 0.26);
  zoneLoquet.position.set(-0.02, 0.02, -0.06);
  loquet.add(boite(0.014, 0.03, 0.15, M.laiton, 0, 0, -0.06), sphere(0.014, M.laitonSombre, -0.012, 0, -0.125), zoneLoquet);
  loquet.position.set(xVitrine - 0.245, 1.05, zVitrine + 0.52);
  vitrine.add(loquet);
  piece(
    {
      type: 'bascule',
      id: 'loquet',
      proprietaire: 'vitrine',
      objet: loquet,
      axe: 'x',
      angles: [0, 1.15],
      etat: false,
      valeur: 0,
      disponible: () => !vitrineOuverte,
      surBascule: (etat, moteur) => {
        if (!etat) return;
        vitrineOuverte = true;
        moteur.son('grincement', 0.15);
        moteur.message('Le loquet se soulève : la porte vitrée s\'ouvre.');
      },
    },
    zoneLoquet,
  );
  const priseGrand = piece({
    type: 'ramassable',
    id: 'grand-engrenage',
    proprietaire: 'boite',
    objet: grandEngrenage,
    nom: 'Grand engrenage',
    article: 'grand-engrenage',
    pris: false,
    disponible: () => ouvertureBoite > 0.7,
    refus: () => 'La boîte est fermée.',
  });
  const zoneBoite = zoneDeTouche(0.26, 0.26, 0.4);
  zoneBoite.position.set(posBoite[0], posBoite[1] + 0.1, posBoite[2]);
  const objetBoite = interactif(
    'boite',
    'Boîte à molettes',
    'F',
    boiteVitrine,
    zoneBoite,
    // De face, un peu au-dessus : on voit les molettes, et l'intérieur une fois le couvercle levé.
    vue([posBoite[0] - 0.08, posBoite[1] + 0.09, posBoite[2]], 0.62, -90, 58, { azimutLibre: 40, hauteurMin: 18, hauteurMax: 88, distanceMin: 0.3 }),
    () => {
      if (!boiteOuverte) return 'Les trois molettes tournent : appuie dessus, ou fais-les tourner du doigt.';
      if (!priseGrand.pris) return 'Appuie sur le grand engrenage pour le prendre.';
      return null;
    },
  );
  objetBoite.dans = 'vitrine';
  objetBoite.ferme = () => (ouvertureVitrine > 0.7 ? null : 'La porte vitrée est fermée par un loquet.');
  objetBoite.surZoom = (moteur) => {
    if (!boiteOuverte) moteur.noter('boite');
  };
  const visuelVitrine = vitrine;
  const zoneVitrine = zoneDeTouche(0.56, 1.95, 1.16);
  zoneVitrine.position.set(xVitrine, 0.98, zVitrine);
  interactif(
    'vitrine',
    'Vitrine',
    'F',
    visuelVitrine,
    zoneVitrine,
    vue([xVitrine - 0.1, 1.0, zVitrine], 1.25, -90, 78, { azimutLibre: 45, hauteurMin: 50, hauteurMax: 95 }),
    () => {
      if (!vitrineOuverte) return 'Un loquet tient la porte vitrée fermée : appuie dessus pour le soulever.';
      if (!priseGrand.pris) return 'Appuie sur la boîte pour la regarder de près.';
      return null;
    },
  );

  // ---------- Tableau (mur est) ----------
  const tableau = new THREE.Group();
  const toile = new THREE.Mesh(
    new THREE.PlaneGeometry(0.5, 0.62),
    new THREE.MeshStandardMaterial({ map: textureSymbole('oeil', '#3d4a3a', '#e6d28a'), roughness: 0.85 }),
  );
  toile.rotation.y = -Math.PI / 2;
  toile.position.x = -0.022;
  toile.receiveShadow = true;
  tableau.add(boite(0.04, 0.74, 0.62, M.laitonSombre, 0, 0, 0), toile);
  const zTableau = 0.3;
  tableau.position.set(EST - 0.02, 1.55, zTableau);
  const zoneTableau = zoneDeTouche(0.2, 0.9, 0.78);
  zoneTableau.position.set(EST - 0.1, 1.55, zTableau);
  interactif(
    'tableau',
    'Tableau',
    'T',
    tableau,
    zoneTableau,
    vue([EST - 0.04, 1.55, zTableau], 1.0, -90, 88, { azimutLibre: 35, hauteurMin: 70, hauteurMax: 100 }),
  ).surZoom = (moteur) => moteur.noter('oeil');

  // ---------- Interrupteur sans manette (mur est, près de l'entrée) ----------
  const interrupteur = new THREE.Group();
  interrupteur.add(
    boite(0.03, 0.2, 0.13, M.laiton, 0, 0, 0),
    boite(0.012, 0.09, 0.03, M.noir, -0.012, 0, 0),
    boite(0.012, 0.022, 0.022, M.fer, -0.016, 0, 0), // le logement carré où manque la manette
  );
  // La manette, cachée tant qu'on ne l'a pas posée ; elle bascule de haut en bas.
  const levier = new THREE.Group();
  const manettePosee = formeManette();
  manettePosee.scale.setScalar(0.72);
  manettePosee.rotation.y = Math.PI; // elle pointe vers la pièce
  const zoneLevier = zoneDeTouche(0.26, 0.2, 0.16);
  zoneLevier.position.set(-0.1, 0, 0);
  levier.add(manettePosee, zoneLevier);
  levier.position.set(-0.016, 0, 0);
  levier.rotation.z = -0.55;
  levier.visible = false;
  interrupteur.add(levier);
  const zInterrupteur = 1.45;
  interrupteur.position.set(EST - 0.015, 1.3, zInterrupteur);
  const zoneInterrupteur = zoneDeTouche(0.22, 0.4, 0.34);
  zoneInterrupteur.position.set(EST - 0.1, 1.3, zInterrupteur);
  const bascule = piece(
    {
      type: 'bascule',
      id: 'manette-interrupteur',
      proprietaire: 'interrupteur',
      objet: levier,
      axe: 'z',
      angles: [-0.55, 0.55],
      etat: false,
      valeur: 0,
      disponible: () => levier.visible,
      surBascule: (etat, moteur) => {
        moteur.allumer(etat);
        if (etat) moteur.son('lampe', 0.12);
        if (etat) moteur.message('Clac ! Une lampe s\'allume au-dessus de la table.');
      },
    },
    zoneLevier,
  );
  interactif(
    'interrupteur',
    'Interrupteur',
    'D',
    interrupteur,
    zoneInterrupteur,
    vue([EST - 0.06, 1.3, zInterrupteur], 0.62, -90, 85, { azimutLibre: 50, hauteurMin: 60, hauteurMax: 105 }),
    () => {
      if (!levier.visible) return 'Il manque la manette de cet interrupteur.';
      if (!bascule.etat) return 'Appuie sur la manette pour la basculer.';
      return null;
    },
  );
  utilisations.push({
    article: 'manette',
    sur: 'interrupteur',
    effet: (moteur) => {
      manetteEnPlace = true;
      levier.visible = true;
      moteur.message('La manette s\'emboîte dans l\'interrupteur. Appuie dessus pour la basculer.');
    },
  });

  ombres(groupe);
  for (const sansOmbre of [plafond, vitreAvant, abatJour, ampoule, fil]) sansOmbre.castShadow = false;
  fenetre.traverse((o) => (o.castShadow = false));
  couloir.traverse((o) => (o.castShadow = false));

  // ---------- Lumières ----------
  const ciel = new THREE.HemisphereLight(0x4f6488, 0x1c1612, 0.6);
  const lune = new THREE.SpotLight(0x8fb0e6, 16, 10, 0.8, 1, 1.4);
  lune.position.set(OUEST + 0.15, 1.9, -0.1);
  lune.target.position.set(1.0, 0, 0.3);
  const spot = new THREE.SpotLight(0xffd9a0, 0, 6, 0.72, 0.6, 1.6);
  spot.position.set(0, 1.94, 0);
  spot.target.position.set(0, 0.75, 0);
  spot.castShadow = true;
  spot.shadow.mapSize.set(1024, 1024);
  spot.shadow.camera.near = 0.2;
  spot.shadow.camera.far = 4;
  spot.shadow.bias = -0.0004;
  spot.shadow.normalBias = 0.012;
  spot.shadow.radius = 4;
  const eclat = new THREE.PointLight(0xffd0a0, 0, 9, 1.6);
  eclat.position.set(0, 1.75, 0);
  groupe.add(ciel, lune, lune.target, spot, spot.target, eclat);

  const cielSombre = new THREE.Color(0x4f6488);
  const cielEclaire = new THREE.Color(0x9a8a76);

  // ---------- Mécanismes animés par le niveau ----------
  const poserMecanisme = (): void => {
    const angle = pieceManivelle.angle;
    rouePetite.rotation.z = angle;
    roueFixe.rotation.z = -angle + Math.PI / 10;
    roueGrande.rotation.z = (angle * RAYON_PETIT) / RAYON_GRAND + 0.1;
    couvercle.rotation.x = -adoucir(progression) * 1.2;
  };
  const poserSortie = (): void => {
    const a = adoucir(ouvertureSortie);
    battant.rotation.y = a * 1.75;
    lampeSortie.intensity = 9 * a;
  };
  const haut = new THREE.Vector3();
  let derniereDent = 0;
  const pieceCle = pieces.find((p) => p.id === 'cle-serrure');

  const niveau: Niveau = {
    numero: 1,
    titre: 'Le cabinet de curiosités',
    groupe,
    lieux: creerLieux(),
    lieuDeDepart: 'A',
    objets,
    pieces,
    articles: ARTICLES,
    assemblages: ASSEMBLAGES,
    utilisations,
    sol: { minX: OUEST, maxX: EST, minZ: NORD, maxZ: SUD },
    // Emprise au sol des meubles : on les contourne en marchant.
    obstacles: [
      { minX: -0.525, maxX: 0.525, minZ: -0.36, maxZ: 0.36 }, // table
      { minX: xBureau - 0.31, maxX: xBureau + 0.31, minZ: zBureau - 0.65, maxZ: zBureau + 0.65 },
      { minX: xEtagere - 0.67, maxX: xEtagere + 0.67, minZ: NORD, maxZ: zEtagere + 0.15 },
      { minX: xVitrine - 0.23, maxX: EST, minZ: zVitrine - 0.55, maxZ: zVitrine + 0.55 },
    ],
    hauteurDesYeux: 1.55,
    carnet: CARNET,
    etapes: creerEtapes(),
    sortie: { depart: [0, -1.05], arrivee: [0, NORD - 0.9], regard: new THREE.Vector3(0, 1.3, NORD) },
    suite: {
      texte: 'Facile hein ? Maintenant les choses sérieuses…',
      position: [0, NORD - 0.45],
      regard: new THREE.Vector3(0, 1.3, Z_FOND),
      portes: portesSuivantes,
    },
    avancer(dt: number, moteur: Moteur) {
      // La lune au fond de la tasse : il faut la voir de dessus, de près ou en la tenant.
      const regard = moteur.regard();
      if (tasse.parent !== groupe) {
        // Tenue devant les yeux : son ouverture doit être tournée vers nous.
        haut.set(0, 1, 0).transformDirection(tasse.matrixWorld);
        if (haut.z > 0.62) moteur.noter('lune');
      } else if (regard?.objet === 'tasse' && regard.hauteur < 34) {
        moteur.noter('lune');
      }
      // La porte vitrée s'ouvre une fois le loquet soulevé.
      const cibleVitrine = vitrineOuverte ? 1 : 0;
      if (ouvertureVitrine !== cibleVitrine) {
        ouvertureVitrine = approcher(ouvertureVitrine, cibleVitrine, dt / 0.9);
        poserVitrine();
        if (ouvertureVitrine === cibleVitrine) moteur.rafraichir();
      }
      // Le couvercle de la boîte se lève une fois les molettes réglées.
      const cibleBoite = boiteOuverte ? 1 : 0;
      if (ouvertureBoite !== cibleBoite) {
        ouvertureBoite = approcher(ouvertureBoite, cibleBoite, dt / 0.9);
        poserBoite();
        if (ouvertureBoite === cibleBoite) moteur.rafraichir();
      }
      // La manivelle entraîne les roues, qui lèvent le couvercle.
      if (petitPose && grandPose) {
        const avancee = Math.min(1, Math.abs(pieceManivelle.angle) / COURSE_MANIVELLE);
        // Le cliquet du mécanisme : un petit bruit sec tous les huitièmes de tour.
        const dent = Math.floor(Math.abs(pieceManivelle.angle) / (Math.PI / 4));
        if (dent !== derniereDent) {
          derniereDent = dent;
          if (progression < 1) moteur.son('cliquet');
        }
        if (avancee > progression) {
          progression = avancee;
          if (progression >= 1) {
            moteur.declic('fort');
            moteur.son('reussite', 0.2);
            moteur.message('Le couvercle est levé. Une clé repose dans le coffret.');
            moteur.rafraichir();
          }
        }
        poserMecanisme();
      }
      // La porte du fond s'ouvre sur le couloir.
      if (sortieOuverte && ouvertureSortie < 1) {
        ouvertureSortie = Math.min(1, ouvertureSortie + dt / 1.8);
        poserSortie();
      }
    },
    indice({ lumiere, regard }) {
      if (sortieOuverte) return null;
      if (clePosee) return INDICES.porte;
      if (priseCle.pris) return INDICES.cle;
      // Dans le noir, le coffret ne répond pas : il faut d'abord allumer. La vitrine et sa boîte, elles, restent libres.
      if (!lumiere && !(!boiteOuverte && (regard === 'boite' || regard === 'vitrine'))) return INDICES.lumiere;
      if (progression >= 1) return INDICES.cle;
      if (petitPose && grandPose) return INDICES.manivelle;
      // Devant la vitrine ou sa boîte encore fermée, c'est d'elle qu'on parle.
      if (!boiteOuverte && (regard === 'boite' || regard === 'vitrine')) return INDICES.boite;
      if (cadranResolu) {
        // Le petit engrenage en poche, il reste à sortir le grand de sa boîte.
        const aLePetit = petitPose || prisePetit.pris;
        return aLePetit && !priseGrand.pris ? INDICES.boite : INDICES.engrenages;
      }
      return INDICES.cadran;
    },
    sauver: () => ({
      manette: manetteEnPlace,
      cadran: cadranResolu,
      petit: petitPose,
      grand: grandPose,
      couvercle: Math.round(progression * 1000) / 1000,
      vitrine: vitrineOuverte,
      boite: boiteOuverte,
      cle: clePosee,
    }),
    restaurer(propre) {
      manetteEnPlace = propre.manette === true;
      levier.visible = manetteEnPlace;
      cadranResolu = propre.cadran === true;
      petitPose = propre.petit === true;
      rouePetite.visible = petitPose;
      grandPose = propre.grand === true;
      roueGrande.visible = grandPose;
      progression = Math.min(1, Math.max(0, Number(propre.couvercle) || 0));
      pieceManivelle.angle = pieceManivelle.angleCible = progression * COURSE_MANIVELLE;
      manivelle.rotation.x = pieceManivelle.angle;
      derniereDent = Math.floor(Math.abs(pieceManivelle.angle) / (Math.PI / 4));
      poserMecanisme();
      vitrineOuverte = propre.vitrine === true;
      ouvertureVitrine = vitrineOuverte ? 1 : 0;
      poserVitrine();
      boiteOuverte = propre.boite === true;
      ouvertureBoite = boiteOuverte ? 1 : 0;
      poserBoite();
      clePosee = propre.cle === true;
      cleSerrure.visible = clePosee;
      // La porte n'est jamais enregistrée ouverte : la clé attend d'être tournée.
      if (pieceCle?.type === 'bascule') {
        pieceCle.etat = false;
        pieceCle.valeur = 0;
        cleSerrure.rotation.z = 0;
      }
      sortieOuverte = false;
      ouvertureSortie = 0;
      poserSortie();
    },
    reglerLumiere(t: number) {
      eclaire = t > 0.5;
      ciel.intensity = THREE.MathUtils.lerp(0.6, 1.1, t);
      ciel.color.copy(cielSombre).lerp(cielEclaire, t);
      lune.intensity = THREE.MathUtils.lerp(16, 6, t);
      spot.intensity = 13 * t;
      eclat.intensity = 6 * t;
      matAmpoule.emissiveIntensity = 3 * t;
    },
  };
  niveau.reglerLumiere(0);
  return niveau;
}

/** Les étapes auxquelles le menu de test sait sauter. */
/** L'aide, étape par étape : une piste vague, une piste précise, puis la solution. */
const INDICES: Record<'lumiere' | 'cadran' | 'boite' | 'engrenages' | 'manivelle' | 'cle' | 'porte', Indice> = {
  lumiere: {
    etape: 'lumiere',
    titre: 'Y voir plus clair',
    paliers: [
      'Il fait bien sombre, et le coffret de la table ne se laisse pas manipuler dans le noir. Un interrupteur est fixé au mur, à droite de l\'entrée… mais il lui manque quelque chose.',
      'Il manque sa manette. Elle est en deux morceaux : fouille le bureau et l\'étagère.',
      'Ouvre le tiroir du bureau et prends la poignée en bois. Prends la tige en laiton sur l\'étagère. Ouvre le sac et glisse l\'une sur l\'autre : tu obtiens une manette. Pose-la sur l\'interrupteur, puis appuie dessus.',
    ],
  },
  cadran: {
    etape: 'cadran',
    titre: 'Le cadran du coffret',
    paliers: [
      'Le coffret sur la table porte un cadran à trois anneaux. Les bons symboles ne sont pas sur le coffret : ils sont cachés ailleurs dans la pièce.',
      'Trois objets cachent chacun un symbole : une tasse, une peluche et un tableau. Regarde-les de près. Pour la tasse, il faut regarder au fond.',
      'Anneau extérieur : la lune. Anneau du milieu : l\'étoile. Anneau du centre : l\'œil. Amène chacun sous la petite pointe, en haut du cadran.',
    ],
  },
  engrenages: {
    etape: 'engrenages',
    titre: 'Le mécanisme du coffret',
    paliers: [
      'Le cadran a libéré quelque chose sur le coffret. Fais-en le tour : il manque des pièces à l\'arrière.',
      'Le petit tiroir qui s\'est ouvert sur le côté droit du coffret contient un engrenage. Un autre, plus grand, est enfermé dans une boîte, dans la vitrine.',
      'Prends le petit engrenage dans le tiroir du coffret. Sors le grand de la boîte de la vitrine (elle a sa propre énigme). Regarde le coffret de près, par l\'arrière, et glisse chaque roue dessus.',
    ],
  },
  boite: {
    etape: 'boite',
    titre: 'La boîte de la vitrine',
    paliers: [
      'Soulève le loquet de la vitrine : sur la tablette, une boîte est fermée par trois molettes. Les dessins gravés au-dessus ressemblent à des choses qu\'on voit dans la pièce.',
      'Chaque molette attend un nombre. Combien y a-t-il de bougies, de cristaux et de bocaux dans la pièce ? Cherche partout : sur le bureau, sur l\'étagère, dans la vitrine.',
      'Quatre bougies, trois cristaux, deux bocaux. Règle les molettes, de gauche à droite, sur quatre points, trois points et deux points : le couvercle se soulève. Le grand engrenage est dedans.',
    ],
  },
  manivelle: {
    etape: 'manivelle',
    titre: 'Ouvrir le coffret',
    paliers: [
      'Le mécanisme est complet. Il reste à le mettre en mouvement.',
      'Une manivelle dépasse sur le côté gauche du coffret.',
      'Regarde le coffret de près et tourne la manivelle (ou appuie dessus plusieurs fois) jusqu\'à ce que le couvercle soit levé.',
    ],
  },
  cle: {
    etape: 'cle',
    titre: 'La clé',
    paliers: [
      'Le coffret est ouvert. Ce qu\'il contient ouvre autre chose.',
      'Une clé va dans une serrure. Il y a une porte au fond de la pièce.',
      'Prends la clé dans le coffret, va à la porte du fond et glisse la clé sur la serrure.',
    ],
  },
  porte: {
    etape: 'porte',
    titre: 'La porte du fond',
    paliers: [
      'La clé est en place, mais la porte est toujours fermée.',
      'Une clé, ça se tourne.',
      'Regarde la serrure de près, puis appuie sur la clé pour la tourner.',
    ],
  },
};

function creerEtapes(): Etape[] {
  const etat = (
    sac: string[],
    pieces: Record<string, number>,
    lumiere: boolean,
    carnet: string[],
    propre: Record<string, number | boolean>,
  ): EtatNiveau => ({ sac, pieces, lumiere, carnet, propre });
  const manette = { 'tiroir-bureau': 1, poignee: 1, tige: 1 };
  const lumiere = { ...manette, 'manette-interrupteur': 1 };
  const cadran = { ...lumiere, 'anneau-1': CADRAN[0].cible, 'anneau-2': CADRAN[1].cible, 'anneau-3': CADRAN[2].cible, 'tiroir-coffret': 1 };
  const molettes = Object.fromEntries(MOLETTES.map((m, i) => [`molette-${i + 1}`, m.nombre - 1]));
  const roues = { ...cadran, 'tiroir-coffret': 1, 'petit-engrenage': 1, loquet: 1, ...molettes, 'grand-engrenage': 1 };
  const cle = { ...roues, cle: 1 };
  const carnet = CARNET.map((e) => e.id);
  const a = { manette: true };
  const b = { ...a, cadran: true };
  const c = { ...b, vitrine: true, boite: true };
  const d = { ...c, petit: true, grand: true };
  const e = { ...d, couvercle: 1 };
  return [
    { id: 'debut', nom: 'Début', etat: etat([], {}, false, [], {}) },
    { id: 'manette', nom: 'Manette assemblée', etat: etat(['manette'], manette, false, [], {}) },
    { id: 'lumiere', nom: 'Lumière allumée', etat: etat([], lumiere, true, [], a) },
    { id: 'cadran', nom: 'Cadran réglé', etat: etat([], cadran, true, carnet, b) },
    { id: 'engrenages', nom: 'Engrenages dans le sac', etat: etat(['petit-engrenage', 'grand-engrenage'], roues, true, carnet, c) },
    { id: 'mecanisme', nom: 'Engrenages posés', etat: etat([], roues, true, carnet, d) },
    { id: 'cle', nom: 'Clé dans le sac', etat: etat(['cle'], cle, true, carnet, e) },
    { id: 'serrure', nom: 'Clé dans la serrure', etat: etat([], cle, true, carnet, { ...e, cle: true }) },
  ];
}

function creerLieux(): Lieu[] {
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  return [
    { id: 'A', nom: 'Entrée', position: [0, 1.95], regard: v(0, 1.2, 0) },
    { id: 'B', nom: 'Bureau', position: [-1.5, 1.55], regard: v(OUEST + 0.4, 0.75, 1.55) },
    { id: 'C', nom: 'Étagère', position: [-2.05, -1.2], regard: v(-2.05, 1.05, NORD + 0.17) },
    { id: 'D', nom: 'Interrupteur', position: [2.0, 1.45], regard: v(EST, 1.3, 1.45) },
    { id: 'E', nom: 'Table', position: [0, 1.05], regard: v(0, 0.85, 0) },
    { id: 'F', nom: 'Vitrine', position: [1.45, -1.25], regard: v(EST - 0.26, 1.05, -1.25) },
    { id: 'G', nom: 'Porte du fond', position: [0.1, -1.5], regard: v(0.15, 1.1, NORD) },
    { id: 'T', nom: 'Tableau', position: [1.75, 0.3], regard: v(EST, 1.5, 0.3) },
  ];
}
