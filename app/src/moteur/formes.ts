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

export type Symbole = 'lune' | 'etoile' | 'oeil';

/** Dessine un symbole (une forme, jamais seulement une couleur) sur une petite image. */
export function textureSymbole(symbole: Symbole, fond: string, trait: string): THREE.CanvasTexture {
  const t = 256;
  const c = document.createElement('canvas');
  c.width = t;
  c.height = t;
  const g = c.getContext('2d')!;
  g.fillStyle = fond;
  g.fillRect(0, 0, t, t);
  g.fillStyle = trait;
  g.strokeStyle = trait;
  g.lineWidth = 12;
  g.lineJoin = 'round';
  const m = t / 2;
  if (symbole === 'lune') {
    g.beginPath();
    g.arc(m, m, 78, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = fond;
    g.beginPath();
    g.arc(m + 38, m - 14, 66, 0, Math.PI * 2);
    g.fill();
  } else if (symbole === 'etoile') {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 88 : 36;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const x = m + Math.cos(a) * r;
      const y = m + Math.sin(a) * r;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.closePath();
    g.fill();
  } else {
    g.beginPath();
    g.moveTo(m - 96, m);
    g.quadraticCurveTo(m, m - 86, m + 96, m);
    g.quadraticCurveTo(m, m + 86, m - 96, m);
    g.closePath();
    g.stroke();
    g.beginPath();
    g.arc(m, m, 30, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Volume invisible, plus gros que l'objet, pour qu'un doigt le touche facilement. */
export function zoneDeTouche(largeur: number, hauteur: number, profondeur: number): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({ visible: false });
  const m = new THREE.Mesh(new THREE.BoxGeometry(largeur, hauteur, profondeur), mat);
  m.userData.zoneDeTouche = true;
  return m;
}
