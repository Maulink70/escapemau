// Description d'un niveau, séparée du moteur : ajouter un niveau = écrire un
// fichier de ce genre, sans toucher au moteur.
import * as THREE from 'three';
import type { Rectangle } from '../moteur/chemin';

/** Endroit de la pièce où le joueur peut se rendre. */
export interface Lieu {
  id: string;
  nom: string;
  /** Position des pieds du joueur (x, z). */
  position: [number, number];
  /** Point regardé en arrivant. */
  regard: THREE.Vector3;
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

/** Objet sur lequel on peut zoomer (double appui) puis agir. */
export interface ObjetInteractif {
  id: string;
  nom: string;
  lieu: string;
  /** Ce qui reçoit le halo. */
  objet: THREE.Object3D;
  /** Volume invisible qui facilite le toucher (caché quand l'objet n'est plus là). */
  zone?: THREE.Object3D;
  vue: VueRapprochee;
  /** Faux quand l'objet a été emporté : plus de halo, plus de zoom. */
  actif: boolean;
  /** Petite phrase d'aide affichée en vue rapprochée, selon l'état du moment. */
  astuce?: () => string | null;
}

// ---------- Pièces qu'on manipule en vue rapprochée ----------

export type AxeRotation = 'x' | 'y' | 'z';

/** Ce que le niveau peut demander au moteur depuis ses réactions. */
export interface Moteur {
  allumer(allume: boolean): void;
  message(texte: string): void;
  /** Petit choc dans les doigts (vibration) quand un mécanisme s'enclenche. */
  declic(force?: 'leger' | 'fort'): void;
  /** À appeler quand le niveau a montré, caché ou changé quelque chose. */
  rafraichir(): void;
}

interface PieceDeBase {
  id: string;
  /** Identifiant de l'objet interactif auquel la pièce appartient. */
  proprietaire: string;
  objet: THREE.Object3D;
  /** Faux tant que la pièce n'est pas accessible (cachée, pas encore posée…). */
  disponible?: () => boolean;
}

/** Pièce qui coulisse (tiroir) : un appui l'ouvre ou la ferme, on peut aussi la tirer. */
export interface Glissiere extends PieceDeBase {
  type: 'glissiere';
  /** Direction d'ouverture, dans le repère du parent de la pièce. */
  axe: THREE.Vector3;
  course: number;
  /** Position quand la pièce est fermée. */
  fermee: THREE.Vector3;
  /** 0 = fermée, 1 = ouverte. */
  ouverture: number;
  cible: number;
  surFin?: (ouverte: boolean, moteur: Moteur) => void;
}

/** Pièce à deux positions (manette, levier). */
export interface Bascule extends PieceDeBase {
  type: 'bascule';
  axe: AxeRotation;
  /** Angles (radians) en position arrêt puis marche. */
  angles: [number, number];
  etat: boolean;
  /** 0 = arrêt, 1 = marche (valeur animée). */
  valeur: number;
  surBascule?: (etat: boolean, moteur: Moteur) => void;
}

/** Pièce qui tourne par crans (anneau de cadran, molette). */
export interface Rotatif extends PieceDeBase {
  type: 'rotatif';
  axe: AxeRotation;
  crans: number;
  /** Cran courant (0 à crans - 1). */
  cran: number;
  /** Angle affiché et angle voulu, en radians (peuvent dépasser un tour). */
  angle: number;
  angleCible: number;
  surCran?: (cran: number, moteur: Moteur) => void;
}

/** Objet qu'on prend en main : il flotte devant les yeux, puis va dans le sac ou retourne à sa place. */
export interface Ramassable extends PieceDeBase {
  type: 'ramassable';
  nom: string;
  /** Article du sac obtenu ; absent = l'objet est reposé à sa place après examen. */
  article?: string;
  pris: boolean;
}

export type Piece = Glissiere | Bascule | Rotatif | Ramassable;

// ---------- Le sac ----------

/** Objet qu'on peut avoir dans le sac. */
export interface Article {
  id: string;
  nom: string;
  description: string;
  /** Fabrique la forme 3D de l'objet. */
  creer(): THREE.Object3D;
}

/** Deux articles glissés l'un sur l'autre en donnent un nouveau. */
export interface Assemblage {
  a: string;
  b: string;
  resultat: string;
}

/** Un article glissé sur un objet du décor produit un effet. */
export interface Utilisation {
  article: string;
  /** Identifiant de l'objet interactif visé. */
  sur: string;
  effet(moteur: Moteur): void;
}

export interface Niveau {
  numero: number;
  titre: string;
  groupe: THREE.Group;
  lieux: Lieu[];
  lieuDeDepart: string;
  objets: ObjetInteractif[];
  /** Le sol de la pièce, vu de dessus : on peut marcher partout dessus… */
  sol: Rectangle;
  /** … sauf à travers les meubles (leur emprise au sol). */
  obstacles: Rectangle[];
  hauteurDesYeux: number;
  /** Allume ou éteint la lumière principale (0 = pénombre, 1 = allumé). */
  reglerLumiere(niveau: number): void;
  pieces: Piece[];
  articles: Article[];
  assemblages: Assemblage[];
  utilisations: Utilisation[];
}

/** Marque un objet 3D : le toucher mène à ce lieu. */
export function meneA(objet: THREE.Object3D, lieu: string): void {
  objet.userData.lieu = lieu;
}

/** Marque un objet 3D : il appartient à cet objet interactif. */
export function appartientA(objet: THREE.Object3D, idObjet: string): void {
  objet.userData.interactif = idObjet;
}

/** Marque un objet 3D : il fait partie de cette pièce manipulable. */
export function pieceDe(objet: THREE.Object3D, idPiece: string): void {
  objet.userData.piece = idPiece;
}
