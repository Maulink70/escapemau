// Formes simples et matières de la maquette. Chaque objet fabriqué ici pourra
// être remplacé plus tard par son modèle Blender (.glb) sans changer l'énigme.
import * as THREE from 'three';

export function matiere(couleur: number, rugosite = 0.8, metal = 0): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: couleur, roughness: rugosite, metalness: metal });
}

export const MATIERES = {
  sol: matiere(0x4a3524, 0.85),
  mur: matiere(0x3c4a45, 0.95),
  plafond: matiere(0x26221d, 1),
  bois: matiere(0x6b4a2c, 0.75),
  boisClair: matiere(0x8a6238, 0.7),
  boisFonce: matiere(0x402b19, 0.8),
  laiton: matiere(0xc9a24a, 0.38, 0.85),
  laitonSombre: matiere(0x8f7436, 0.5, 0.8),
  fer: matiere(0x4c4c4c, 0.55, 0.7),
  porcelaine: matiere(0xe8e2d2, 0.35),
  peluche: matiere(0xb08a5a, 1),
  tissuRouge: matiere(0xa8483a, 0.95),
  noir: matiere(0x0c0b0a, 0.9),
  papier: matiere(0xd9c9a3, 0.9),
  reliure1: matiere(0x5c2f2a, 0.8),
  reliure2: matiere(0x2f4a4f, 0.8),
  reliure3: matiere(0x6a5a2c, 0.8),
};

export function ombres<T extends THREE.Object3D>(objet: T): T {
  objet.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return objet;
}

export function boite(
  largeur: number,
  hauteur: number,
  profondeur: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(largeur, hauteur, profondeur), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export type Axe = 'x' | 'y' | 'z';

export function cylindre(
  rayon: number,
  longueur: number,
  mat: THREE.Material,
  axe: Axe = 'y',
  segments = 24,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rayon, rayon, longueur, segments), mat);
  if (axe === 'x') m.rotation.z = Math.PI / 2;
  if (axe === 'z') m.rotation.x = Math.PI / 2;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function sphere(rayon: number, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(rayon, 20, 14), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Roue dentée plate, couchée dans le plan XY, épaisseur le long de Z. */
export function engrenage(rayon: number, dents: number, epaisseur: number, mat: THREE.Material): THREE.Mesh {
  const forme = new THREE.Shape();
  const creux = rayon * 0.82;
  const pas = (Math.PI * 2) / dents;
  for (let i = 0; i < dents; i++) {
    const a = i * pas;
    const points: Array<[number, number]> = [
      [creux, a],
      [rayon, a + pas * 0.18],
      [rayon, a + pas * 0.42],
      [creux, a + pas * 0.6],
    ];
    points.forEach(([r, angle], j) => {
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r;
      if (i === 0 && j === 0) forme.moveTo(x, y);
      else forme.lineTo(x, y);
    });
  }
  forme.closePath();
  const trou = new THREE.Path();
  trou.absarc(0, 0, rayon * 0.16, 0, Math.PI * 2, true);
  forme.holes.push(trou);
  const geo = new THREE.ExtrudeGeometry(forme, { depth: epaisseur, bevelEnabled: false, curveSegments: 12 });
  geo.translate(0, 0, -epaisseur / 2);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export type Symbole =
  | 'lune'
  | 'etoile'
  | 'oeil'
  | 'triangle'
  | 'losange'
  | 'croix'
  | 'goutte'
  | 'sablier'
  | 'eclair'
  | 'carre'
  // Les nombres en points (comme sur un dé) et les dessins gravés de la boîte de la vitrine.
  | 'points1'
  | 'points2'
  | 'points3'
  | 'points4'
  | 'points5'
  | 'points6'
  | 'bougie'
  | 'cristal'
  | 'bocal';

/** Où tombent les points d'un nombre de 1 à 6, comme sur un dé (fractions de la demi-largeur). */
const POINTS: Array<Array<[number, number]>> = [
  [[0, 0]],
  [[-0.5, -0.5], [0.5, 0.5]],
  [[-0.5, -0.5], [0, 0], [0.5, 0.5]],
  [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]],
  [[-0.5, -0.5], [0.5, -0.5], [0, 0], [-0.5, 0.5], [0.5, 0.5]],
  [[-0.5, -0.6], [0.5, -0.6], [-0.5, 0], [0.5, 0], [-0.5, 0.6], [0.5, 0.6]],
];

const dessins = new Map<string, HTMLCanvasElement>();

/** Un symbole (une forme, jamais seulement une couleur) dessiné sur une petite image au fond transparent. */
export function dessinSymbole(symbole: Symbole, trait: string): HTMLCanvasElement {
  const cle = `${symbole}|${trait}`;
  const connu = dessins.get(cle);
  if (connu) return connu;
  const t = 256;
  const c = document.createElement('canvas');
  c.width = t;
  c.height = t;
  const g = c.getContext('2d')!;
  g.fillStyle = trait;
  g.strokeStyle = trait;
  g.lineWidth = 14;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const m = t / 2;
  const polygone = (points: Array<[number, number]>): void => {
    g.beginPath();
    points.forEach(([x, y], i) => (i === 0 ? g.moveTo(m + x, m + y) : g.lineTo(m + x, m + y)));
    g.closePath();
  };
  if (symbole.startsWith('points')) {
    for (const [x, y] of POINTS[Number(symbole.slice(6)) - 1]) {
      g.beginPath();
      g.arc(m + x * 96, m + y * 96, 24, 0, Math.PI * 2);
      g.fill();
    }
  } else if (symbole === 'bougie') {
    // Une bougie sur sa coupelle, avec sa flamme.
    g.fillRect(m - 26, m - 30, 52, 104);
    g.fillRect(m - 62, m + 80, 124, 18);
    g.beginPath();
    g.moveTo(m, m - 104);
    g.bezierCurveTo(m + 34, m - 62, m + 18, m - 40, m, m - 40);
    g.bezierCurveTo(m - 18, m - 40, m - 34, m - 62, m, m - 104);
    g.fill();
  } else if (symbole === 'cristal') {
    // Un cristal taillé : deux pointes, et les arêtes de ses facettes.
    g.lineWidth = 12;
    polygone([
      [0, -100],
      [62, -18],
      [0, 100],
      [-62, -18],
    ]);
    g.stroke();
    g.beginPath();
    g.moveTo(m - 62, m - 18);
    g.lineTo(m + 62, m - 18);
    g.moveTo(m, m - 100);
    g.lineTo(m, m + 100);
    g.stroke();
  } else if (symbole === 'bocal') {
    // Un bocal ventru, fermé par un couvercle plus étroit.
    g.lineWidth = 12;
    g.beginPath();
    g.roundRect(m - 62, m - 46, 124, 142, 26);
    g.stroke();
    g.fillRect(m - 46, m - 92, 92, 34);
    g.beginPath();
    g.moveTo(m - 30, m + 20);
    g.lineTo(m + 30, m + 20);
    g.stroke();
  } else if (symbole === 'lune') {
    g.beginPath();
    g.arc(m, m, 78, 0, Math.PI * 2);
    g.fill();
    // Le croissant : on retire un second disque, décalé.
    g.globalCompositeOperation = 'destination-out';
    g.beginPath();
    g.arc(m + 38, m - 14, 66, 0, Math.PI * 2);
    g.fill();
    g.globalCompositeOperation = 'source-over';
  } else if (symbole === 'etoile') {
    const points: Array<[number, number]> = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 88 : 36;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      points.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    polygone(points);
    g.fill();
  } else if (symbole === 'oeil') {
    g.lineWidth = 12;
    g.beginPath();
    g.moveTo(m - 96, m);
    g.quadraticCurveTo(m, m - 86, m + 96, m);
    g.quadraticCurveTo(m, m + 86, m - 96, m);
    g.closePath();
    g.stroke();
    g.beginPath();
    g.arc(m, m, 30, 0, Math.PI * 2);
    g.fill();
  } else if (symbole === 'triangle') {
    polygone([
      [0, -80],
      [78, 60],
      [-78, 60],
    ]);
    g.stroke();
  } else if (symbole === 'losange') {
    polygone([
      [0, -92],
      [60, 0],
      [0, 92],
      [-60, 0],
    ]);
    g.fill();
  } else if (symbole === 'croix') {
    g.lineWidth = 30;
    g.lineCap = 'butt';
    g.beginPath();
    g.moveTo(m - 82, m);
    g.lineTo(m + 82, m);
    g.moveTo(m, m - 82);
    g.lineTo(m, m + 82);
    g.stroke();
  } else if (symbole === 'goutte') {
    g.beginPath();
    g.moveTo(m, m - 94);
    g.bezierCurveTo(m + 92, m + 6, m + 62, m + 88, m, m + 88);
    g.bezierCurveTo(m - 62, m + 88, m - 92, m + 6, m, m - 94);
    g.fill();
  } else if (symbole === 'sablier') {
    polygone([
      [-66, -84],
      [66, -84],
      [0, 0],
      [66, 84],
      [-66, 84],
      [0, 0],
    ]);
    g.fill();
  } else if (symbole === 'eclair') {
    polygone([
      [22, -94],
      [-52, 12],
      [-6, 12],
      [-26, 94],
      [54, -20],
      [6, -20],
    ]);
    g.fill();
  } else {
    g.strokeRect(m - 64, m - 64, 128, 128);
  }
  dessins.set(cle, c);
  return c;
}

/** Le symbole seul, en image (pour le carnet). */
export function imageSymbole(symbole: Symbole, trait: string): string {
  return dessinSymbole(symbole, trait).toDataURL('image/png');
}

/** Un symbole sur un fond uni (tableau, t-shirt, fond de tasse). */
export function textureSymbole(symbole: Symbole, fond: string, trait: string): THREE.CanvasTexture {
  const t = 256;
  const c = document.createElement('canvas');
  c.width = t;
  c.height = t;
  const g = c.getContext('2d')!;
  g.fillStyle = fond;
  g.fillRect(0, 0, t, t);
  g.drawImage(dessinSymbole(symbole, trait), 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Des symboles gravés en rond sur un disque (anneau de cadran), fond transparent.
 * Le premier est en haut, les suivants dans le sens des aiguilles d'une montre.
 * `rayon` et `taille` sont des fractions du rayon du disque.
 */
export function textureAnneau(symboles: Symbole[], rayon: number, taille: number, trait: string): THREE.CanvasTexture {
  const t = 512;
  const c = document.createElement('canvas');
  c.width = t;
  c.height = t;
  const g = c.getContext('2d')!;
  const cote = (taille * t) / 2;
  symboles.forEach((symbole, k) => {
    g.save();
    g.translate(t / 2, t / 2);
    g.rotate((k * Math.PI * 2) / symboles.length);
    g.drawImage(dessinSymbole(symbole, trait), -cote / 2, (-rayon * t) / 2 - cote / 2, cote, cote);
    g.restore();
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Un mot gravé (plaque de porte), sur fond transparent : quatre fois plus large que haut. */
export function textureTexte(texte: string, trait: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = trait;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = 'bold 78px Georgia, "Times New Roman", serif';
  g.fillText(texte, 256, 68, 480);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Volume invisible, plus gros que l'objet, pour qu'un doigt le touche facilement. */
export function zoneDeTouche(largeur: number, hauteur: number, profondeur: number): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({ visible: false });
  const m = new THREE.Mesh(new THREE.BoxGeometry(largeur, hauteur, profondeur), mat);
  m.userData.zoneDeTouche = true;
  return m;
}
