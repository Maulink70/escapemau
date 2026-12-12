// Niveau 2 — pour l'instant, seulement son entrée : la porte « Auvernier » s'ouvre, on entre dans
// une grande salle très haute, moderne et gothique, et on découvre la colonne en pierre du centre.
// Ébauche en formes simples : le niveau lui-même reste à imaginer avec Mauro.

import * as THREE from 'three';
import { MATIERES as M, boite, cylindre, sphere, textureTexte, matiere } from '../moteur/formes';
import type { Entree } from './types';

const LARGEUR = 14;
const PROFONDEUR = 20;
const HAUTEUR = 17;
/** La colonne est au milieu de la salle. */
const Z_COLONNE = -9.5;
const DEMI_PORTE = 0.33;
const HAUT_PORTE = 2.0;

// Matières de la salle, faites une seule fois (la scène peut être rejouée).
const beton = matiere(0x2b2e35, 0.92);
const dalle = matiere(0x17191e, 0.32, 0.15);
const voute = matiere(0x23262d, 1);
const acier = matiere(0x0d0e11, 0.5, 0.6);
const pierre = matiere(0x9a927f, 0.88);
const pierreSombre = matiere(0x5d584d, 0.9);
const vitrail = new THREE.MeshBasicMaterial({ color: 0xa9c4ee, fog: false });
const trait = new THREE.MeshBasicMaterial({ color: 0xffd9a0, fog: false });
/** Fines lignes de lumière froide sous les arcs : on les voit en levant les yeux. */
const lueur = new THREE.MeshBasicMaterial({ color: 0x7f9ad0, fog: false });
const OPACITE_RAI = 0.02;
const faisceau = new THREE.MeshBasicMaterial({
  color: 0xffe2b0,
  vertexColors: true,
  transparent: true,
  opacity: OPACITE_RAI,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  side: THREE.DoubleSide,
  fog: false,
});
let plaqueAuvernier: THREE.MeshStandardMaterial | null = null;

function adoucir(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

/** Un cône de lumière, vif en haut et presque éteint en bas (plusieurs cônes emboîtés font un bord doux). */
function cone(rayonHaut: number, rayonBas: number, hauteur: number): THREE.Mesh {
  const g = new THREE.CylinderGeometry(rayonHaut, rayonBas, hauteur, 40, 1, true);
  const pos = g.attributes.position;
  const couleurs = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) couleurs.fill(pos.getY(i) > 0 ? 1 : 0.22, i * 3, i * 3 + 3);
  g.setAttribute('color', new THREE.BufferAttribute(couleurs, 3));
  return new THREE.Mesh(g, faisceau);
}

/** Une haute fenêtre étroite terminée en ogive, vue de face (dans le plan x, y), le bas en y = 0. */
function lancette(largeur: number, hauteur: number): THREE.Group {
  const g = new THREE.Group();
  const l = largeur / 2;
  const droit = hauteur - largeur * 1.1;
  const forme = new THREE.Shape();
  forme.moveTo(-l, 0);
  forme.lineTo(l, 0);
  forme.lineTo(l, droit);
  forme.quadraticCurveTo(l, droit + largeur * 0.7, 0, hauteur);
  forme.quadraticCurveTo(-l, droit + largeur * 0.7, -l, droit);
  forme.lineTo(-l, 0);
  g.add(new THREE.Mesh(new THREE.ShapeGeometry(forme, 10), vitrail));
  // Des fers fins en travers, et un meneau au milieu : le côté moderne.
  g.add(boite(0.05, droit, 0.04, acier, 0, droit / 2, 0.02));
  for (let y = 1.6; y < droit; y += 1.6) g.add(boite(largeur, 0.04, 0.04, acier, 0, y, 0.02));
  return g;
}

/** La porte « Auvernier », comme au bout du couloir du niveau 1 : le cadre reste, le battant pivote. */
function porteAuvernier(): { cadre: THREE.Group; battant: THREE.Group } {
  plaqueAuvernier ??= new THREE.MeshStandardMaterial({
    map: textureTexte('Auvernier', '#1d1608'),
    transparent: true,
    depthWrite: false,
    roughness: 0.7,
    metalness: 0.1,
  });
  const cadre = new THREE.Group();
  cadre.add(
    boite(0.07, 2.08, 0.08, M.boisClair, -0.365, 1.04, 0.04),
    boite(0.07, 2.08, 0.08, M.boisClair, 0.365, 1.04, 0.04),
    boite(0.8, 0.08, 0.08, M.boisClair, 0, 2.08, 0.04),
  );
  // Le battant tourne autour de ses gonds, à gauche.
  const battant = new THREE.Group();
  battant.position.set(-DEMI_PORTE, 0, 0);
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.115), plaqueAuvernier);
  plaque.position.set(DEMI_PORTE, 1.62, 0.062);
  battant.add(
    boite(0.66, 2.0, 0.05, M.bois, DEMI_PORTE, 1.0, 0.025),
    boite(0.5, 0.62, 0.02, M.boisFonce, DEMI_PORTE, 1.08, 0.055),
    boite(0.5, 0.62, 0.02, M.boisFonce, DEMI_PORTE, 0.4, 0.055),
    sphere(0.035, M.laiton, DEMI_PORTE + 0.24, 0.98, 0.09),
    boite(0.52, 0.15, 0.012, M.laiton, DEMI_PORTE, 1.62, 0.055),
    plaque,
  );
  cadre.add(battant);
  return { cadre, battant };
}

/** L'entrée du niveau 2 : la porte s'ouvre, on avance dans la salle, on lève les yeux, on revient à la colonne. */
export function creerEntreeNiveau2(): Entree {
  const groupe = new THREE.Group();
  groupe.name = 'entree-niveau-2';

  // ---------- Le bout de couloir d'où l'on vient (z > 0) ----------
  const couloir = new THREE.Group();
  const cote = 0.95 - DEMI_PORTE;
  couloir.add(
    boite(1.9, 0.1, 2.8, M.sol, 0, -0.05, 1.4),
    boite(1.9, 0.1, 2.8, M.plafond, 0, 2.65, 1.4),
    boite(0.1, 2.6, 2.8, M.mur, -1.0, 1.3, 1.4),
    boite(0.1, 2.6, 2.8, M.mur, 1.0, 1.3, 1.4),
    boite(cote, 2.6, 0.1, M.mur, -(DEMI_PORTE + cote / 2), 1.3, -0.05),
    boite(cote, 2.6, 0.1, M.mur, DEMI_PORTE + cote / 2, 1.3, -0.05),
    boite(DEMI_PORTE * 2, 2.6 - HAUT_PORTE, 0.1, M.mur, 0, (2.6 + HAUT_PORTE) / 2, -0.05),
  );
  const { cadre, battant } = porteAuvernier();
  couloir.add(cadre);
  const lampeCouloir = new THREE.PointLight(0xffe2b0, 2.2, 6, 1.4);
  lampeCouloir.position.set(0, 2.0, 1.5);
  couloir.add(lampeCouloir);
  groupe.add(couloir);

  // ---------- La grande salle (z < 0) ----------
  const salle = new THREE.Group();
  const zMilieu = -0.1 - PROFONDEUR / 2;
  const grandCote = LARGEUR / 2 - DEMI_PORTE;
  salle.add(
    boite(LARGEUR, 0.2, PROFONDEUR, dalle, 0, -0.1, zMilieu),
    boite(LARGEUR, 0.2, PROFONDEUR, voute, 0, HAUTEUR + 0.1, zMilieu),
    boite(0.3, HAUTEUR, PROFONDEUR, beton, -LARGEUR / 2 - 0.15, HAUTEUR / 2, zMilieu),
    boite(0.3, HAUTEUR, PROFONDEUR, beton, LARGEUR / 2 + 0.15, HAUTEUR / 2, zMilieu),
    boite(LARGEUR, HAUTEUR, 0.3, beton, 0, HAUTEUR / 2, -0.1 - PROFONDEUR - 0.15),
    // Le mur par lequel on entre, percé de la porte.
    boite(grandCote, HAUTEUR, 0.2, beton, -(DEMI_PORTE + grandCote / 2), HAUTEUR / 2, -0.2),
    boite(grandCote, HAUTEUR, 0.2, beton, DEMI_PORTE + grandCote / 2, HAUTEUR / 2, -0.2),
    boite(DEMI_PORTE * 2, HAUTEUR - HAUT_PORTE, 0.2, beton, 0, (HAUTEUR + HAUT_PORTE) / 2, -0.2),
  );

  // Hautes fenêtres en ogive sur les deux longs murs, et une grande au fond.
  const zFenetres = [-2.6, -6.05, -9.5, -12.95, -16.4];
  for (const z of zFenetres) {
    for (const sens of [-1, 1]) {
      const f = lancette(0.95, 10.5);
      f.position.set(sens * (LARGEUR / 2 - 0.02), 2.4, z);
      f.rotation.y = -sens * (Math.PI / 2);
      salle.add(f);
    }
  }
  const grande = lancette(2.3, 12.5);
  grande.position.set(0, 2.2, -0.1 - PROFONDEUR + 0.02);
  salle.add(grande);

  // Piliers fins entre les fenêtres, et arcs brisés en acier noir qui se rejoignent au faîte.
  const X_PILIER = 5.1;
  const H_PILIER = 11.5;
  const H_FAITE = 16.3;
  const portee = Math.hypot(X_PILIER, H_FAITE - H_PILIER);
  const pente = Math.atan2(H_FAITE - H_PILIER, X_PILIER);
  for (const z of [-0.9, -4.3, -7.75, -11.25, -14.7, -18.15]) {
    for (const sens of [-1, 1]) {
      salle.add(
        boite(0.42, H_PILIER, 0.42, beton, sens * X_PILIER, H_PILIER / 2, z),
        boite(0.6, 0.12, 0.6, acier, sens * X_PILIER, 0.06, z),
        boite(0.56, 0.1, 0.56, acier, sens * X_PILIER, H_PILIER, z),
      );
      const arc = new THREE.Group();
      arc.add(boite(portee, 0.2, 0.2, acier), boite(portee - 0.5, 0.035, 0.035, lueur, 0, -0.118, 0));
      arc.position.set((sens * X_PILIER) / 2, (H_PILIER + H_FAITE) / 2, z);
      arc.rotation.z = -sens * pente;
      salle.add(arc);
    }
  }
  salle.add(boite(0.16, 0.16, PROFONDEUR - 1.4, acier, 0, H_FAITE, zMilieu));

  // Au sol, un trait de lumière mène de la porte à la colonne, et l'entoure.
  const longueur = -Z_COLONNE - 1.6 - 0.5;
  salle.add(boite(0.06, 0.012, longueur, trait, 0, 0.006, -0.5 - longueur / 2));
  const cercle = new THREE.Mesh(new THREE.RingGeometry(1.57, 1.63, 64), trait);
  cercle.rotation.x = -Math.PI / 2;
  cercle.position.set(0, 0.008, Z_COLONNE);
  salle.add(cercle);

  // ---------- La colonne en pierre, au centre ----------
  const colonne = new THREE.Group();
  const etage = (rayon: number, hauteur: number, y: number, mat: THREE.Material, facettes = 40): void => {
    const c = cylindre(rayon, hauteur, mat, 'y', facettes);
    c.position.y = y + hauteur / 2;
    colonne.add(c);
  };
  etage(0.92, 0.16, 0, pierreSombre);
  etage(0.74, 0.12, 0.16, pierre);
  etage(0.56, 0.86, 0.28, pierre, 14);
  etage(0.7, 0.1, 1.14, pierre);
  etage(0.78, 0.07, 1.24, pierreSombre);
  // Sur le dessus, un disque plus sombre cerclé de laiton : c'est de là que sortira le mécanisme.
  etage(0.34, 0.012, 1.31, M.laitonSombre);
  etage(0.3, 0.016, 1.31, pierreSombre);
  // Trois anneaux de laiton autour du fût.
  for (const y of [0.42, 0.7, 0.98]) etage(0.575, 0.025, y, M.laitonSombre, 14);
  colonne.position.set(0, 0, Z_COLONNE);
  salle.add(colonne);

  // Un rai de lumière tombe du faîte sur la colonne.
  for (const k of [0.45, 0.72, 1]) {
    const rai = cone(0.2 * k, 1.5 * k, H_FAITE - 0.4);
    rai.position.set(0, (H_FAITE - 0.4) / 2 + 0.2, Z_COLONNE);
    salle.add(rai);
  }
  const spot = new THREE.SpotLight(0xffdfae, 0, 30, 0.13, 0.7, 1);
  spot.position.set(0, H_FAITE, Z_COLONNE);
  spot.target.position.set(0, 0.6, Z_COLONNE);
  salle.add(spot, spot.target);

  // La clarté froide des fenêtres.
  const ciel = new THREE.HemisphereLight(0x9fb6e6, 0x1a1c22, 0);
  const lune = new THREE.DirectionalLight(0x9db8ee, 0);
  lune.position.set(-6, 9, -4);
  lune.target.position.set(2, 0, -10);
  const fond = new THREE.PointLight(0xa9c4ee, 0, 26, 1.2);
  fond.position.set(0, 7, -0.1 - PROFONDEUR + 1.2);
  salle.add(ciel, lune, lune.target, fond);
  groupe.add(salle);
  groupe.traverse((o) => {
    o.castShadow = false;
    o.receiveShadow = false;
  });

  const yeux = 1.52;
  return {
    groupe,
    reflets: 0.22,
    brume: { couleur: 0x07090d, pres: 16, loin: 46 },
    depart: { position: new THREE.Vector3(0, yeux, 1.9), regard: new THREE.Vector3(0, 1.3, 0) },
    plans: [
      // La porte s'ouvre : on reste devant, on s'approche à peine.
      { position: new THREE.Vector3(0, yeux, 1.5), regard: new THREE.Vector3(0, 1.35, -3), duree: 2.6 },
      // On passe la porte et on avance dans la salle.
      { position: new THREE.Vector3(0, yeux, -3.4), regard: new THREE.Vector3(0, 1.6, Z_COLONNE), duree: 3.6 },
      // On lève les yeux le long du rai de lumière, jusqu'aux arcs.
      { position: new THREE.Vector3(0, yeux, -4.6), regard: new THREE.Vector3(0, 13.5, Z_COLONNE), duree: 3.0 },
      // Puis le regard redescend sur la colonne.
      { position: new THREE.Vector3(0, yeux, -5.9), regard: new THREE.Vector3(0, 0.55, Z_COLONNE), duree: 3.0 },
    ],
    avancer(t) {
      battant.rotation.y = adoucir((t - 0.5) / 1.9) * 1.5;
      // La salle s'éclaire pendant que la porte s'ouvre.
      const jour = adoucir((t - 0.4) / 2.4);
      ciel.intensity = 0.75 * jour;
      lune.intensity = 0.55 * jour;
      fond.intensity = 9 * jour;
      spot.intensity = 46 * adoucir((t - 1.6) / 2.2);
      faisceau.opacity = OPACITE_RAI * adoucir((t - 1.6) / 2.2);
    },
    sons: [
      { nom: 'serrure', a: 0.15 },
      { nom: 'porte', a: 0.55 },
      { nom: 'pas', a: 3.0 },
      { nom: 'pas', a: 3.5 },
      { nom: 'pas', a: 4.0 },
      { nom: 'pas', a: 4.5 },
      { nom: 'pas', a: 5.0 },
      { nom: 'pas', a: 5.5 },
      { nom: 'pas', a: 9.9 },
      { nom: 'pas', a: 10.5 },
      { nom: 'reussite', a: 11.4 },
    ],
  };
}
