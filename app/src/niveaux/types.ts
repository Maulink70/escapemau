// Description d'un niveau, séparée du moteur : ajouter un niveau = écrire un
// fichier de ce genre, sans toucher au moteur.
import * as THREE from 'three';
import type { Rectangle } from '../moteur/chemin';
import type { Symbole } from '../moteur/formes';
import type { NomSon } from '../moteur/sons';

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
  /** Objet allongé le long de x : de combien la vue glisse vers le bout par lequel on le regarde (m). */
  glissement?: number;
}

/** Objet sur lequel on peut zoomer (double appui) puis agir. */
export interface ObjetInteractif {
  id: string;
  nom: string;
  lieu: string;
  /** Ce qu'on voit de l'objet dans le décor. */
  objet: THREE.Object3D;
  /** Volume invisible qui facilite le toucher (caché quand l'objet n'est plus là). */
  zone?: THREE.Object3D;
  vue: VueRapprochee;
  /** Faux quand l'objet a été emporté : plus de vue rapprochée. */
  actif: boolean;
  /** Objet rangé dans un autre (une boîte dans une vitrine) : on y arrive depuis la vue rapprochée de celui-ci, et on y revient. */
  dans?: string;
  /** Phrase dite tant qu'on ne peut pas le regarder de près (meuble fermé…), sinon `null`. */
  ferme?: () => string | null;
  /** Petite phrase d'aide affichée en vue rapprochée, selon l'état du moment. */
  astuce?: () => string | null;
  /** Appelé quand on arrive en vue rapprochée sur l'objet. */
  surZoom?: (moteur: Moteur) => void;
}

// ---------- Pièces qu'on manipule en vue rapprochée ----------

export type AxeRotation = 'x' | 'y' | 'z';

/** Ce que le niveau peut demander au moteur depuis ses réactions. */
export interface Moteur {
  allumer(allume: boolean): void;
  message(texte: string): void;
  /** Petit choc dans les doigts (vibration) et bruit sec quand un mécanisme s'enclenche. */
  declic(force?: 'leger' | 'fort'): void;
  /** Joue un bruitage (dans `delai` secondes). */
  son(nom: NomSon, delai?: number): void;
  /** À appeler quand le niveau a montré, caché ou changé quelque chose. */
  rafraichir(): void;
  /** Inscrit un indice dans le carnet (une seule fois). */
  noter(id: string): void;
  /** Ce qu'on regarde de près : l'objet, et d'où (degrés). `null` hors de la vue rapprochée. */
  regard(): { objet: string; azimut: number; hauteur: number } | null;
  /** Côté d'où le joueur voit un objet, en degrés (0 = depuis +z, 90 = depuis +x, 180 = depuis -z). */
  azimutDe(idObjet: string): number;
  lumiere(): boolean;
  /** Le niveau est réussi : la scène de fin commence. */
  finir(): void;
}

interface PieceDeBase {
  id: string;
  /** Identifiant de l'objet interactif auquel la pièce appartient. */
  proprietaire: string;
  objet: THREE.Object3D;
  /** Faux tant que la pièce n'est pas accessible (cachée, pas encore posée…). */
  disponible?: () => boolean;
  /** Phrase dite quand on touche la pièce alors qu'elle n'est pas disponible. */
  refus?: () => string | null;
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
  /** Appelé quand l'objet arrive devant les yeux. */
  surPrise?: (moteur: Moteur) => void;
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
  /** Phrase de refus si ce n'est pas possible pour l'instant (mauvais côté…), sinon `null`. */
  refus?: (moteur: Moteur) => string | null;
  effet(moteur: Moteur): void;
}

// ---------- Carnet, étapes, sauvegarde ----------

/** Indice que le joueur a vu : il s'inscrit dans le carnet et se relit à tout moment. */
export interface EntreeCarnet {
  id: string;
  titre: string;
  texte: string;
  symbole?: Symbole;
}

/** Tout ce qu'il faut pour remettre un niveau dans l'état où on l'a laissé. */
export interface EtatNiveau {
  sac: string[];
  /** Valeur de chaque pièce : tiroir ouvert (1) ou fermé (0), cran d'un anneau, objet pris (1)… */
  pieces: Record<string, number>;
  lumiere: boolean;
  carnet: string[];
  /** Ce que le niveau retient en plus (manette posée, cadran résolu…). */
  propre: Record<string, number | boolean>;
}

/** Étape du niveau à laquelle le menu de test sait sauter. */
export interface Etape {
  id: string;
  nom: string;
  etat: EtatNiveau;
}

/** Scène de fin : d'où la caméra regarde la porte s'ouvrir, puis jusqu'où elle avance. */
export interface Sortie {
  depart: [number, number];
  arrivee: [number, number];
  regard: THREE.Vector3;
}

/** Une porte entre lesquelles le joueur choisit, une fois sorti du niveau. */
export interface PorteSuivante {
  id: string;
  /** Le nom écrit sur la porte. */
  nom: string;
  objet: THREE.Object3D;
  /** Numéro du niveau où elle mène ; `null` : la porte est fermée à clé. */
  niveau: number | null;
}

/** Ce qui attend le joueur après la sortie : une phrase, puis des portes à choisir. */
export interface Suite {
  texte: string;
  /** Où le joueur se tient pour choisir (x, z), et ce qu'il regarde. */
  position: [number, number];
  regard: THREE.Vector3;
  portes: PorteSuivante[];
}

/** L'aide d'une étape : une piste vague, une piste précise, puis la solution. */
export interface Indice {
  etape: string;
  /** Ce que le joueur cherche à faire à cette étape, en quelques mots. */
  titre: string;
  paliers: [string, string, string];
}

/** Un plan d'une scène d'entrée : où est la caméra, ce qu'elle regarde, et le temps mis pour y arriver. */
export interface PlanEntree {
  position: THREE.Vector3;
  regard: THREE.Vector3;
  /** Secondes pour arriver à ce plan depuis le précédent. */
  duree: number;
}

/**
 * Scène d'entrée d'un niveau : un petit film joué par le moteur, sans que le joueur ait la main
 * (une porte s'ouvre, on entre, on découvre la salle). Elle a son propre décor.
 */
export interface Entree {
  groupe: THREE.Group;
  depart: { position: THREE.Vector3; regard: THREE.Vector3 };
  plans: PlanEntree[];
  /** Force des reflets d'ambiance pendant la scène. */
  reflets: number;
  /** Brume qui noie le fond de la salle. */
  brume?: { couleur: number; pres: number; loin: number };
  /** Ce qui bouge tout seul (porte, lumières) : `t` = secondes depuis le début. */
  avancer?(t: number): void;
  /** Bruitages, chacun à sa seconde. */
  sons?: { nom: NomSon; a: number }[];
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
  carnet: EntreeCarnet[];
  etapes: Etape[];
  sortie: Sortie;
  /** Après la scène de fin : les portes vers la suite du jeu (absent : on passe tout de suite au résultat). */
  suite?: Suite;
  /** Animations propres au niveau (portes, engrenages…), à chaque image. */
  avancer?(dt: number, moteur: Moteur): void;
  /**
   * L'aide pour l'étape où en est le joueur (`null` quand il n'y a plus rien à trouver).
   * Les trois paliers vont de la piste vague à la solution.
   */
  indice(contexte: { sac: string[]; lumiere: boolean; regard: string | null }): Indice | null;
  /** Ce que le niveau retient en plus des pièces et du sac. */
  sauver(): Record<string, number | boolean>;
  restaurer(propre: Record<string, number | boolean>): void;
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
