// Description d'un niveau, séparée du moteur : ajouter un niveau = écrire un
// fichier de ce genre, sans toucher au moteur.
import * as THREE from 'three';

/** Endroit de la pièce où le joueur peut se rendre. */
export interface Lieu {
  id: string;
  nom: string;
  /** Position des pieds du joueur (x, z). */
  position: [number, number];
  /** Point regardé en arrivant. */
  regard: THREE.Vector3;
  /** Vrai si on peut s'y rendre dans la pénombre. */
  accessibleDansLeNoir: boolean;
}

/** Vue rapprochée d'un objet : la caméra tourne autour de lui. */
export interface VueRapprochee {
  cible: THREE.Vector3;
  distance: number;
  distanceMin: number;
  distanceMax: number;
  /** Angle autour de l'objet, en degrés (0 = caméra côté +Z). */
  azimut: number;
  /** Écart permis autour de l'azimut de départ (180 = tour complet). */
  azimutLibre: number;
  /** Angle depuis la verticale, en degrés (0 = vu de dessus, 90 = à hauteur). */
  hauteur: number;
  hauteurMin: number;
  hauteurMax: number;
}

/** Objet sur lequel on peut zoomer (double appui) et, plus tard, agir. */
export interface ObjetInteractif {
  id: string;
  nom: string;
  lieu: string;
  /** Ce qui reçoit le halo. */
  objet: THREE.Object3D;
  vue: VueRapprochee;
}

export interface Niveau {
  numero: number;
  titre: string;
  groupe: THREE.Group;
  lieux: Lieu[];
  lieuDeDepart: string;
  objets: ObjetInteractif[];
  /** Meubles et zones qui, touchés, mènent à un lieu. */
  hauteurDesYeux: number;
  /** Allume ou éteint la lumière principale (0 = pénombre, 1 = allumé). */
  reglerLumiere(niveau: number): void;
}

/** Marque un objet 3D : le toucher mène à ce lieu. */
export function meneA(objet: THREE.Object3D, lieu: string): void {
  objet.userData.lieu = lieu;
}

/** Marque un objet 3D : il appartient à cet objet interactif. */
export function appartientA(objet: THREE.Object3D, idObjet: string): void {
  objet.userData.interactif = idObjet;
}
