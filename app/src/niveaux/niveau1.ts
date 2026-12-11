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
  zoneDeTouche,
  matiere,
  ombres,
} from '../moteur/formes';
import {
  appartientA,
  meneA,
  pieceDe,
  type Article,
  type Assemblage,
  type Lieu,
  type Niveau,
  type ObjetInteractif,
  type Piece,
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
];

const ASSEMBLAGES: Assemblage[] = [{ a: 'poignee', b: 'tige', resultat: 'manette' }];

export function creerNiveau1(): Niveau {
  const groupe = new THREE.Group();
  groupe.name = 'niveau-1';
  const objets: ObjetInteractif[] = [];
  const pieces: Piece[] = [];
  const utilisations: Utilisation[] = [];

  /** Déclare un objet interactif : son visuel (halo) et sa zone de touche. */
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
    groupe.add(visuel);
    // Une zone déjà rangée dans le visuel (tiroir) bouge avec lui.
    if (!zone.parent) groupe.add(zone);
    const objet: ObjetInteractif = { id, nom, lieu, objet: visuel, zone, vue: vueRapprochee, actif: true, astuce };
    objets.push(objet);
    return objet;
  }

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
  const murNord = boite(LARGEUR, HAUTEUR, 0.1, M.mur, 0, HAUTEUR / 2, NORD - 0.05);
  const murSud = boite(LARGEUR, HAUTEUR, 0.1, M.mur, 0, HAUTEUR / 2, SUD + 0.05);
  const murOuest = boite(0.1, HAUTEUR, PROFONDEUR, M.mur, OUEST - 0.05, HAUTEUR / 2, 0);
  const murEst = boite(0.1, HAUTEUR, PROFONDEUR, M.mur, EST + 0.05, HAUTEUR / 2, 0);
  groupe.add(sol, plafond, murNord, murSud, murOuest, murEst);
  // Plinthes, pour donner l'échelle
  groupe.add(
    boite(LARGEUR, 0.12, 0.03, M.boisFonce, 0, 0.06, NORD + 0.015),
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

  const porteFond = new THREE.Group();
  porteFond.add(
    boite(0.95, 2.05, 0.05, M.bois, 0, 1.025, 0),
    boite(0.1, 2.15, 0.08, M.boisClair, -0.52, 1.075, 0),
    boite(0.1, 2.15, 0.08, M.boisClair, 0.52, 1.075, 0),
    boite(1.14, 0.1, 0.08, M.boisClair, 0, 2.15, 0),
    boite(0.7, 0.75, 0.02, M.boisFonce, 0, 1.5, 0.03),
    boite(0.7, 0.75, 0.02, M.boisFonce, 0, 0.55, 0.03),
  );
  porteFond.position.set(0, 0, NORD + 0.03);
  groupe.add(porteFond);
  meneA(porteFond, 'G');

  const serrure = new THREE.Group();
  const poignee = sphere(0.04, M.laiton, 0, 0.13, 0.05);
  const tigePoignee = cylindre(0.012, 0.06, M.laiton, 'z');
  tigePoignee.position.set(0, 0.13, 0.02);
  const trou = boite(0.016, 0.05, 0.005, M.noir, 0, -0.03, 0.014);
  const trouRond = cylindre(0.014, 0.005, M.noir, 'z');
  trouRond.position.set(0, 0, 0.014);
  serrure.add(boite(0.09, 0.26, 0.02, M.laiton, 0, 0.04, 0), poignee, tigePoignee, trou, trouRond);
  serrure.position.set(0.34, 0.98, NORD + 0.07);
  const zoneSerrure = zoneDeTouche(0.3, 0.5, 0.25);
  zoneSerrure.position.set(0.34, 1.03, NORD + 0.12);
  interactif(
    'serrure',
    'Serrure de la porte du fond',
    'G',
    serrure,
    zoneSerrure,
    vue([0.34, 1.0, NORD + 0.07], 0.7, 0, 85, { azimutLibre: 40, hauteurMin: 60, hauteurMax: 100 }),
  );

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
  // Face avant vers +z (côté joueur), tiroir à droite (+x), engrenages à
  // l'arrière (-z), manivelle à gauche (-x).
  const coffret = new THREE.Group();
  const matCorps = matiere(0x7a6130, 0.55, 0.55);
  const yCoffret = 0.78;
  coffret.add(
    boite(0.44, 0.16, 0.28, matCorps, 0, 0.08, 0),
    boite(0.455, 0.045, 0.295, M.laitonSombre, 0, 0.1825, 0), // couvercle
  );
  for (const x of [-0.215, 0.215]) {
    for (const z of [-0.135, 0.135]) {
      coffret.add(boite(0.025, 0.21, 0.025, M.laiton, x, 0.105, z)); // cornières
    }
  }
  // Face avant : cadran à trois anneaux
  const anneaux: Array<[number, THREE.Material, number]> = [
    [0.07, M.laitonSombre, 0.01],
    [0.05, M.laiton, 0.016],
    [0.03, matiere(0xe3c77a, 0.3, 0.9), 0.022],
  ];
  anneaux.forEach(([rayon, mat, epaisseur], i) => {
    // Chaque anneau tourne sur lui-même, par crans ; un point noir sert de repère.
    const anneau = new THREE.Group();
    const disque = cylindre(rayon, epaisseur, mat, 'z', 40);
    const point = cylindre(0.0045, 0.002, M.noir, 'z', 12);
    point.position.set(0, rayon - 0.011, epaisseur / 2 + 0.001);
    point.castShadow = false;
    anneau.add(disque, point);
    anneau.position.set(0, 0.085, 0.14 + epaisseur / 2);
    coffret.add(anneau);
    piece({ type: 'rotatif', id: `anneau-${i + 1}`, proprietaire: 'coffret', objet: anneau, axe: 'z', crans: 8, cran: 0, angle: 0, angleCible: 0 });
  });
  const repere = boite(0.014, 0.02, 0.012, M.noir, 0, 0.165, 0.146);
  coffret.add(repere);
  // Face droite : tiroir
  coffret.add(boite(0.012, 0.07, 0.17, M.laiton, 0.226, 0.07, 0), sphere(0.012, M.laitonSombre, 0.24, 0.07, 0));
  // Face arrière : platine, deux axes vides et un engrenage déjà en place
  coffret.add(boite(0.3, 0.12, 0.008, M.laitonSombre, 0, 0.085, -0.144));
  for (const x of [-0.085, 0.06]) {
    const axe = cylindre(0.006, 0.03, M.fer, 'z');
    axe.position.set(x, 0.085, -0.16);
    coffret.add(axe);
  }
  const roueFixe = engrenage(0.028, 10, 0.008, M.laiton);
  roueFixe.position.set(-0.012, 0.1, -0.154);
  coffret.add(roueFixe);
  // Face gauche : manivelle
  const moyeu = cylindre(0.022, 0.014, M.laiton, 'x');
  moyeu.position.set(-0.229, 0.085, 0);
  const bras = boite(0.008, 0.07, 0.016, M.laiton, -0.238, 0.115, 0);
  const manche = cylindre(0.009, 0.04, M.boisFonce, 'x');
  manche.position.set(-0.262, 0.145, 0);
  coffret.add(moyeu, bras, manche);
  coffret.position.set(0, yCoffret, 0);
  const zoneCoffret = zoneDeTouche(0.56, 0.34, 0.4);
  zoneCoffret.position.set(0, yCoffret + 0.12, 0);
  interactif(
    'coffret',
    'Coffret',
    'E',
    coffret,
    zoneCoffret,
    vue([0, yCoffret + 0.1, 0], 0.8, 0, 62, { azimutLibre: 180, hauteurMin: 12, hauteurMax: 88, distanceMin: 0.42 }),
    () => 'Les anneaux du cadran tournent : appuie dessus, ou fais-les tourner du doigt.',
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
  const bocal = cylindre(0.06, 0.18, new THREE.MeshStandardMaterial({ color: 0x8fb8b0, roughness: 0.15, transparent: true, opacity: 0.45 }));
  bocal.position.set(xEtagere + 0.35, 1.51, zEtagere);
  bocal.castShadow = false;
  etagere.add(bocal, boite(0.2, 0.12, 0.2, M.boisClair, xEtagere - 0.35, 0.58, zEtagere));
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
  );
  piece({ type: 'ramassable', id: 'peluche-en-main', proprietaire: 'peluche', objet: peluche, nom: 'Peluche', pris: false }, zonePeluche);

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
  const vitreAvant = boite(0.008, 1.33, 1.02, verre, xVitrine - 0.225, 1.225, zVitrine);
  vitreAvant.castShadow = false;
  vitrine.add(vitreAvant);
  // Curiosités
  const cristal = new THREE.Mesh(new THREE.OctahedronGeometry(0.06), matiere(0x7f6fb0, 0.2, 0.1));
  cristal.position.set(xVitrine, 1.3, zVitrine - 0.3);
  cristal.castShadow = true;
  const globe = sphere(0.075, matiere(0x3f6a6a, 0.6), xVitrine, 0.7, zVitrine + 0.28);
  const piedGlobe = cylindre(0.03, 0.06, M.laitonSombre);
  piedGlobe.position.set(xVitrine, 0.6, zVitrine + 0.28);
  const socle = boite(0.1, 0.03, 0.1, M.boisClair, xVitrine, 0.59, zVitrine - 0.05);
  const grandEngrenage = engrenage(0.075, 14, 0.012, M.laiton);
  grandEngrenage.position.set(xVitrine - 0.02, 0.69, zVitrine - 0.05);
  grandEngrenage.rotation.y = -Math.PI / 2;
  vitrine.add(cristal, globe, piedGlobe, socle, grandEngrenage, boite(0.42, 0.025, 1.04, M.bois, xVitrine, 0.565, zVitrine));
  const loquet = boite(0.02, 0.05, 0.09, M.laiton, xVitrine - 0.235, 1.05, zVitrine + 0.46);
  vitrine.add(loquet);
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
  );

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
      levier.visible = true;
      moteur.message('La manette s\'emboîte dans l\'interrupteur. Appuie dessus pour la basculer.');
    },
  });

  ombres(groupe);
  for (const sansOmbre of [plafond, vitreAvant, abatJour, ampoule, fil]) sansOmbre.castShadow = false;
  fenetre.traverse((o) => (o.castShadow = false));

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
    reglerLumiere(t: number) {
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
