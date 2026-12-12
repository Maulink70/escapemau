// Moteur du jeu : rendu, caméra (regard à 360°, déplacement de lieu en lieu,
// vue rapprochée qui tourne autour d'un objet), objets à portée,
// pièces qu'on manipule (tiroir, manette, anneau), objets tenus devant les yeux, sac.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { chemin, contraindre, type Point } from './chemin';
import { brancherEntrees } from './entrees';
import { Examen, PasseExamen, bornes, liberer } from './examen';
import { Sons, type NomSon } from './sons';
import type {
  Article,
  Bascule,
  Entree,
  EntreeCarnet,
  Etape,
  EtatNiveau,
  Glissiere,
  Indice,
  Lieu,
  Moteur,
  Niveau,
  ObjetInteractif,
  Piece,
  Ramassable,
  Rotatif,
} from '../niveaux/types';

/** « fin » : la scène de fin du niveau se joue, on ne touche plus à rien. */
export type Mode = 'piece' | 'deplacement' | 'zoom' | 'fin' | 'portes' | 'entree';

/** Partie en cours, telle qu'on l'enregistre sur l'appareil. */
export interface Partie {
  etat: EtatNiveau;
  position: [number, number];
  lacet: number;
  tangage: number;
  /** Temps de jeu, en secondes. */
  temps: number;
  /** Nombre de pistes demandées (la solution compte pour une). */
  indices: number;
  /** Pour chaque étape, combien de ses trois pistes ont déjà été vues. */
  paliers?: Record<string, number>;
}

/** Finesse de l'image : « auto » s'adapte toute seule à l'appareil. */
export type Qualite = 'auto' | 'basse' | 'moyenne' | 'haute';

/** Les gestes que le jeu apprend au joueur, signalés quand il les fait. */
export type Geste = 'regarder' | 'marcher' | 'zoomer' | 'approcher' | 'retour';

/** L'aide de l'étape en cours : les pistes déjà vues, et ce qu'il reste à voir. */
export interface EtatIndice {
  etape: string;
  titre: string;
  vus: string[];
  reste: number;
  /** Vrai si la prochaine piste est la solution. */
  solutionEnsuite: boolean;
  /** Pistes demandées depuis le début du niveau. */
  total: number;
}

export interface ResultatNiveau {
  temps: number;
  indices: number;
}

/** Ce que l'interface affiche du sac. */
export interface EtatSac {
  articles: Array<{ id: string; nom: string; description: string; vignette: string }>;
  ouvert: boolean;
}

/** Objet tenu devant les yeux (pris dans le décor, ou sorti du sac). */
export interface EtatExamen {
  nom: string;
  /** Présente pour un objet sorti du sac. */
  description?: string;
  /** « ranger » : il ira dans le sac ; « reposer » : il retourne à sa place ; « remettre » : il retourne dans le sac. */
  action: 'ranger' | 'reposer' | 'remettre';
}

export interface EcouteursJeu {
  message(texte: string): void;
  lieu(nom: string): void;
  mode(mode: Mode, objet: ObjetInteractif | null): void;
  sac(etat: EtatSac): void;
  examen(etat: EtatExamen | null): void;
  /** Vrai si ce point de l'écran est sur l'icône du sac ou sur ses carrés. */
  surLeSac?(x: number, y: number): boolean;
  /** Le carnet a changé ; `nouvelle` = l'entrée qui vient d'être notée. */
  carnet(entrees: EntreeCarnet[], nouvelle: EntreeCarnet | null): void;
  /** Quelque chose a changé dans la partie : c'est le moment d'enregistrer. */
  changement(): void;
  /** La scène de fin est terminée. */
  fin(resultat: ResultatNiveau): void;
  /** Après la sortie, le joueur a poussé une porte qui mène quelque part. */
  porte?(porte: { nom: string; niveau: number }): void;
  /** Le joueur vient de faire ce geste (pour l'apprentissage des gestes). */
  geste?(nom: Geste): void;
}

/** Geste en cours sur une pièce (le doigt l'a attrapée et la fait bouger). */
type Manipulation =
  | { type: 'glissiere'; piece: Glissiere; vx: number; vy: number; l2: number }
  | { type: 'bascule'; piece: Bascule; cumul: number; fait: boolean }
  | { type: 'rotatif'; piece: Rotatif; cx: number; cy: number; dernier: number; sens: number };

interface Transition {
  t: number;
  duree: number;
  p0: THREE.Vector3;
  q0: THREE.Quaternion;
  p1: THREE.Vector3;
  q1: THREE.Quaternion;
  /** Trajet à suivre quand on contourne un meuble (sinon : ligne droite de p0 à p1). */
  trajet?: THREE.Vector3[];
  /** Vrai quand on marche (on entend les pas). */
  pas?: boolean;
  fin: () => void;
}

const RAD = Math.PI / 180;
const FOV_PIECE = 58;
const FOV_ZOOM = 42;
const FOV_HORIZONTAL_MIN = 78;
const TANGAGE_MIN = -1.25;
const TANGAGE_MAX = 1.05;
/** Après une marche vers un point du sol, le regard ne reste pas plus bas que ça. */
const TANGAGE_MARCHE = -0.3;
/** Place que prend le joueur : il reste à cette distance des murs et des meubles. */
const RAYON_JOUEUR = 0.4;
/** En deçà de cette distance, un objet est « à portée » : vue rapprochée, usage d'un objet du sac. */
const PORTEE = 1.4;
/** Distance à laquelle on se place devant un mur ou un élément du décor qu'on a touché. */
const RECUL_DECOR = 0.95;
const ZOOM_PIECE_MAX = 2.4;
/**
 * Dans la pièce, resserrer les doigts (ou molette vers l'arrière) alors que la vue est déjà
 * au plus large fait reculer : tant de mètres chaque fois que le geste divise la vue par e.
 */
const RECUL_PAR_DEZOOM = 2;
/** Le joueur ne prend pas plus d'avance que ça sur la caméra qui le rattrape en douceur. */
const RECUL_EN_ATTENTE = 0.9;
/** Écarter les doigts au-delà de la vue la plus large fait sortir de la vue rapprochée. */
const SORTIE_PAR_DEZOOM = 1.12;

function adoucir(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function limiter(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/** Un objet caché (lui ou l'un de ses parents) ne doit pas arrêter un appui. */
/** Ramène un angle entre -π et π. */
function angleCourt(a: number): number {
  return a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
}

/** Point du trajet à la fraction `a` (0 à 1) de sa longueur. */
function surTrajet(trajet: THREE.Vector3[], a: number, p: THREE.Vector3): void {
  let total = 0;
  for (let i = 1; i < trajet.length; i++) total += trajet[i].distanceTo(trajet[i - 1]);
  let reste = a * total;
  for (let i = 1; i < trajet.length; i++) {
    const l = trajet[i].distanceTo(trajet[i - 1]);
    if (reste <= l || i === trajet.length - 1) {
      p.lerpVectors(trajet[i - 1], trajet[i], l > 0 ? Math.min(1, reste / l) : 1);
      return;
    }
    reste -= l;
  }
}

function estVisible(objet: THREE.Object3D): boolean {
  for (let o: THREE.Object3D | null = objet; o; o = o.parent) {
    if (!o.visible) return false;
  }
  return true;
}

export class Jeu {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV_PIECE, 1, 0.05, 40);
  private composer: EffectComposer;
  private rayon = new THREE.Raycaster();
  private fabrique: () => Niveau;
  private niveau!: Niveau;
  private pieces = new Map<string, Piece>();
  private ecouteurs: EcouteursJeu;
  private examen = new Examen();
  private moteur: Moteur;

  /** Objet du décor tenu devant les yeux. */
  private tenu: Ramassable | null = null;
  private manip: Manipulation | null = null;
  private depassement = 1;
  private dernierDezoom = 0;

  private sac: string[] = [];
  /** Objet du sac montré devant les yeux. */
  private montre: string | null = null;
  /** Objet qu'on emporte sous le doigt vers le décor (x, y : où se trouve le doigt). */
  private porte: { article: string; x: number; y: number; nouveau: boolean } | null = null;
  private sacOuvert = false;
  private vignettes = new Map<string, string>();
  private astucesVues = new Map<string, number>();
  private carnet: string[] = [];
  /** Temps de jeu (secondes) : il ne court que pendant qu'on joue. */
  private temps = 0;
  private chrono = false;
  private indices = 0;
  private paliers: Record<string, number> = {};
  private fini = false;
  /** Les sons du jeu (bruitages et ambiance). */
  readonly sons = new Sons();
  private qualite: Qualite = 'auto';
  private ombres = true;
  private tempsPas = 0;
  private regardGlisse = 0;

  private mode: Mode = 'piece';
  /** Là où se tient le joueur (x, z) : n'importe où sur le sol. */
  private position: Point = [0, 0];
  /** Le lieu marqué où il se tient, s'il est sur l'un d'eux. */
  private lieu: Lieu | null = null;
  private lacet = 0; // rotation gauche-droite voulue
  private tangage = 0; // rotation haut-bas voulue
  private lacetLisse = 0;
  private tangageLisse = 0;
  private zoomPiece = 1;
  /** Là où est la caméra dans la pièce : elle rattrape en douceur `position` quand on recule. */
  private positionLisse: Point | null = null;
  private reculCumule = 0;
  private fovLisse = FOV_PIECE;
  private readonly tmpCentre = new THREE.Vector3();

  private objetZoome: ObjetInteractif | null = null;
  private azimut = 0;
  private hauteur = 60;
  private distance = 1;
  private azimutLisse = 0;
  private hauteurLisse = 60;
  private distanceLisse = 1;

  private transition: Transition | null = null;
  private zoomEnAttente: ObjetInteractif | null = null;
  private dernierObjetTouche: { objet: ObjetInteractif; t: number } | null = null;

  private lumiereCible = 0;
  private lumiere = 0;
  private astucesRestantes = 3;
  /** Scène d'entrée d'un niveau en train d'être jouée (le joueur n'a pas la main). */
  private entree: { scene: Entree; t: number; finie: boolean; fin: () => void } | null = null;
  private readonly regardEntree = new THREE.Vector3();

  private enMarche = false;
  private dernierTemps = 0;
  private ratioPixels: number;
  private ratioMax: number;
  private tempsImages: number[] = [];
  private imagesParSeconde = 0;

  constructor(canvas: HTMLCanvasElement, fabrique: () => Niveau, ecouteurs: EcouteursJeu) {
    this.fabrique = fabrique;
    this.ecouteurs = ecouteurs;
    this.moteur = {
      allumer: (allume) => this.allumer(allume),
      message: (texte) => this.ecouteurs.message(texte),
      declic: (force) => this.declic(force),
      son: (nom, delai) => this.sons.jouer(nom, delai),
      rafraichir: () => {
        this.montrerAstuce();
        this.signaler();
      },
      noter: (id) => this.noter(id),
      regard: () =>
        this.mode === 'zoom' && this.objetZoome && !this.transition
          ? { objet: this.objetZoome.id, azimut: this.azimutLisse, hauteur: this.hauteurLisse }
          : null,
      azimutDe: (idObjet) => this.azimutDe(idObjet),
      lumiere: () => this.lumiereAllumee(),
      finir: () => this.finir(),
    };
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.ratioMax = Math.min(window.devicePixelRatio || 1, 2);
    this.ratioPixels = this.ratioMax;

    this.scene.background = new THREE.Color(0x050506);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.environmentIntensity = 0.12;
    this.scene.add(this.camera);
    this.examen.reflets(this.scene.environment!);

    const cible = new THREE.WebGLRenderTarget(4, 4, { samples: 4, type: THREE.HalfFloatType });
    this.composer = new EffectComposer(this.renderer, cible);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(new PasseExamen(this.examen));
    this.composer.addPass(new OutputPass());

    this.chargerNiveau();
    this.redimensionner();
    window.addEventListener('resize', () => this.redimensionner());
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) this.dernierTemps = performance.now();
    });

    brancherEntrees(canvas, {
      debutGlisser: (x, y) => this.debutGlisser(x, y),
      glisser: (dx, dy, x, y) => this.glisser(dx, dy, x, y),
      finGlisser: () => this.finGlisser(),
      appui: (x, y) => this.appui(x, y),
      doubleAppui: (x, y) => this.doubleAppui(x, y),
      zoomer: (f) => this.zoomer(f),
    });
  }

  /** Construit (ou reconstruit) le niveau : tout repart de zéro. */
  private chargerNiveau(): void {
    this.quitterEntree();
    if (this.niveau) {
      this.scene.remove(this.niveau.groupe);
      liberer(this.niveau.groupe);
    }
    this.examen.vider();
    this.niveau = this.fabrique();
    this.scene.add(this.niveau.groupe);
    this.pieces.clear();
    for (const piece of this.niveau.pieces) this.pieces.set(piece.id, piece);
    this.tenu = null;
    this.manip = null;
    this.sac = [];
    this.montre = null;
    this.porte = null;
    this.sacOuvert = false;
    this.transition = null;
    this.objetZoome = null;
    this.zoomEnAttente = null;
    this.zoomPiece = 1;
    this.carnet = [];
    this.temps = 0;
    this.indices = 0;
    this.paliers = {};
    this.fini = false;
    this.reglerOmbres();
    this.allumer(false, true);
    this.placerAuLieu(this.trouverLieu(this.niveau.lieuDeDepart));
    this.mode = 'piece';
  }

  // ---------- Boucle ----------

  demarrer(): void {
    if (this.enMarche) return;
    this.enMarche = true;
    this.dernierTemps = performance.now();
    const boucle = (t: number) => {
      if (!this.enMarche) return;
      requestAnimationFrame(boucle);
      if (document.hidden) return;
      const dt = Math.min(0.1, (t - this.dernierTemps) / 1000);
      this.dernierTemps = t;
      this.avancer(dt);
      this.composer.render(dt);
      this.mesurer(dt);
    };
    requestAnimationFrame(boucle);
  }

  private avancer(dt: number): void {
    // Lumière : montée douce
    if (this.lumiere !== this.lumiereCible) {
      const pas = dt / 1.1;
      this.lumiere =
        this.lumiereCible > this.lumiere
          ? Math.min(this.lumiereCible, this.lumiere + pas)
          : Math.max(this.lumiereCible, this.lumiere - pas);
      this.appliquerLumiere();
    }

    if (this.chrono && !this.termine) this.temps += dt;
    // Des pas discrets pendant qu'on marche.
    if (this.transition?.pas) {
      this.tempsPas += dt;
      if (this.tempsPas > 0.44) {
        this.tempsPas = 0;
        this.sons.jouer('pas');
      }
    } else {
      this.tempsPas = 0.3;
    }
    this.animerPieces(dt);
    this.niveau.avancer?.(dt, this.moteur);
    this.examen.avancer(dt);

    const k = 1 - Math.exp(-dt * 16);
    if (this.entree) {
      this.avancerEntree(dt);
    } else if (this.tenu) {
      // Un objet est tenu devant les yeux : la caméra ne bouge pas.
    } else if (this.transition) {
      this.positionLisse = null;
      const tr = this.transition;
      tr.t = Math.min(1, tr.t + dt / tr.duree);
      const a = adoucir(tr.t);
      if (tr.trajet) surTrajet(tr.trajet, a, this.camera.position);
      else this.camera.position.lerpVectors(tr.p0, tr.p1, a);
      this.camera.quaternion.slerpQuaternions(tr.q0, tr.q1, a);
      if (tr.t >= 1) {
        this.transition = null;
        tr.fin();
      }
    } else if (this.mode === 'zoom' && this.objetZoome) {
      this.positionLisse = null;
      this.azimutLisse += (this.azimut - this.azimutLisse) * k;
      this.hauteurLisse += (this.hauteur - this.hauteurLisse) * k;
      this.distanceLisse += (this.distance - this.distanceLisse) * k;
      this.poseZoom(this.objetZoome, this.azimutLisse, this.hauteurLisse, this.distanceLisse, this.camera.position, this.camera.quaternion);
    } else {
      this.lacetLisse += (this.lacet - this.lacetLisse) * k;
      this.tangageLisse += (this.tangage - this.tangageLisse) * k;
      // La caméra suit le joueur ; elle ne glisse que sur un petit écart (un pas en arrière).
      let pl = this.positionLisse;
      if (!pl || Math.hypot(this.position[0] - pl[0], this.position[1] - pl[1]) > RECUL_EN_ATTENTE + 0.3) {
        pl = this.positionLisse = [this.position[0], this.position[1]];
      } else {
        const kp = 1 - Math.exp(-dt * 9);
        pl[0] += (this.position[0] - pl[0]) * kp;
        pl[1] += (this.position[1] - pl[1]) * kp;
      }
      this.posePiece(pl, this.lacetLisse, this.tangageLisse, this.camera.position, this.camera.quaternion);
    }

    const fovVoulu = this.fovVoulu();
    this.fovLisse += (fovVoulu - this.fovLisse) * (1 - Math.exp(-dt * 7));
    if (Math.abs(this.camera.fov - this.fovLisse) > 0.01) {
      this.camera.fov = this.fovLisse;
      this.camera.updateProjectionMatrix();
    }
  }

  private mesurer(dt: number): void {
    this.tempsImages.push(dt);
    if (this.tempsImages.length < 45) return;
    const moyenne = this.tempsImages.reduce((a, b) => a + b, 0) / this.tempsImages.length;
    this.tempsImages = [];
    this.imagesParSeconde = Math.round(1 / moyenne);
    // Finesse de l'image adaptée à l'appareil : on baisse si ça saccade (réglage « auto » seulement).
    if (this.qualite !== 'auto') return;
    if (moyenne > 1 / 32 && this.ratioPixels > 0.75) {
      this.ratioPixels = Math.max(0.75, this.ratioPixels - 0.25);
      this.redimensionner();
    } else if (moyenne < 1 / 55 && this.ratioPixels < this.ratioMax) {
      this.ratioPixels = Math.min(this.ratioMax, this.ratioPixels + 0.125);
      this.redimensionner();
    }
  }

  /**
   * Réglage de qualité choisi par le joueur. « basse » : image moins fine et sans ombres ;
   * « moyenne » et « haute » : finesse fixe ; « auto » : le jeu ajuste selon l'appareil.
   */
  reglerQualite(qualite: Qualite): void {
    this.qualite = qualite;
    const ecran = window.devicePixelRatio || 1;
    this.ratioMax = Math.min(ecran, 2);
    if (qualite === 'basse') this.ratioPixels = 0.75;
    else if (qualite === 'moyenne') this.ratioPixels = Math.min(ecran, 1.25);
    else this.ratioPixels = this.ratioMax;
    this.tempsImages = [];
    this.reglerOmbres();
    this.redimensionner();
  }

  /** Les ombres portées coûtent cher : la qualité basse s'en passe. */
  private reglerOmbres(): void {
    this.ombres = this.qualite !== 'basse';
    this.niveau?.groupe.traverse((o) => {
      const lampe = o as THREE.Light & { shadow?: unknown };
      if (!lampe.isLight || !lampe.shadow) return;
      if (lampe.userData.ombre === undefined) lampe.userData.ombre = lampe.castShadow;
      lampe.castShadow = lampe.userData.ombre === true && this.ombres;
    });
  }

  private redimensionner(): void {
    const l = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setPixelRatio(this.ratioPixels);
    this.renderer.setSize(l, h, false);
    this.composer.setPixelRatio(this.ratioPixels);
    this.composer.setSize(l, h);
    this.camera.aspect = l / h;
    this.examen.redimensionner(l / h);
    this.camera.fov = this.fovVoulu();
    this.fovLisse = this.camera.fov;
    this.camera.updateProjectionMatrix();
    // Changer la taille efface l'image : on redessine tout de suite, sinon
    // l'écran clignote en noir le temps d'une image.
    if (this.enMarche) this.composer.render(0);
  }

  /** Champ de vision vertical : élargi quand l'écran est étroit (tablette verticale). */
  private fovVoulu(): number {
    const aspect = this.camera.aspect || 1.6;
    if (this.mode === 'zoom' || (this.transition && this.objetZoome)) {
      const minimum = 2 * Math.atan(Math.tan((52 * RAD) / 2) / aspect) / RAD;
      return Math.min(80, Math.max(FOV_ZOOM, minimum));
    }
    const minimum = 2 * Math.atan(Math.tan((FOV_HORIZONTAL_MIN * RAD) / 2) / aspect) / RAD;
    const base = Math.min(96, Math.max(FOV_PIECE, minimum));
    return (2 * Math.atan(Math.tan((base * RAD) / 2) / this.zoomPiece)) / RAD;
  }

  // ---------- Poses de la caméra ----------

  private posePiece(position: Point, lacet: number, tangage: number, p: THREE.Vector3, q: THREE.Quaternion): void {
    p.set(position[0], this.niveau.hauteurDesYeux, position[1]);
    q.setFromEuler(new THREE.Euler(tangage, lacet, 0, 'YXZ'));
  }

  private poseZoom(o: ObjetInteractif, azimut: number, hauteur: number, distance: number, p: THREE.Vector3, q: THREE.Quaternion): void {
    const a = azimut * RAD;
    const h = Math.max(0.02, hauteur * RAD);
    // Objet allongé : vu par un bout, la vue glisse vers ce bout (ce qui en sort reste à l'image).
    const centre = this.tmpCentre.copy(o.vue.cible);
    centre.x += Math.sin(a) * (o.vue.glissement ?? 0);
    p.set(Math.sin(h) * Math.sin(a), Math.cos(h), Math.sin(h) * Math.cos(a)).multiplyScalar(distance).add(centre);
    const m = new THREE.Matrix4().lookAt(p, centre, new THREE.Vector3(0, 1, 0));
    q.setFromRotationMatrix(m);
  }

  /** Angles pour regarder un point depuis un endroit de la pièce. */
  private regardVers(position: Point, cible: THREE.Vector3): { lacet: number; tangage: number } {
    const dx = cible.x - position[0];
    const dz = cible.z - position[1];
    const dy = cible.y - this.niveau.hauteurDesYeux;
    return {
      lacet: Math.atan2(-dx, -dz),
      tangage: limiter(Math.atan2(dy, Math.hypot(dx, dz)), TANGAGE_MIN, TANGAGE_MAX),
    };
  }

  private placerAuLieu(lieu: Lieu, cible: THREE.Vector3 = lieu.regard): void {
    const r = this.regardVers(lieu.position, cible);
    this.lieu = lieu;
    this.position = [lieu.position[0], lieu.position[1]];
    this.positionLisse = null;
    this.lacet = this.lacetLisse = r.lacet;
    this.tangage = this.tangageLisse = r.tangage;
    this.posePiece(this.position, r.lacet, r.tangage, this.camera.position, this.camera.quaternion);
  }

  private lancerTransition(p1: THREE.Vector3, q1: THREE.Quaternion, fin: () => void, trajet?: THREE.Vector3[], duree?: number): void {
    let distance = this.camera.position.distanceTo(p1);
    if (trajet) {
      distance = 0;
      for (let i = 1; i < trajet.length; i++) distance += trajet[i].distanceTo(trajet[i - 1]);
    }
    this.transition = {
      t: 0,
      duree: duree ?? limiter(0.55 + distance * 0.22, 0.6, 2),
      p0: this.camera.position.clone(),
      q0: this.camera.quaternion.clone(),
      p1,
      q1,
      trajet,
      fin,
    };
  }

  // ---------- Actions ----------

  private trouverLieu(id: string): Lieu {
    const lieu = this.niveau.lieux.find((l) => l.id === id);
    if (!lieu) throw new Error(`Lieu inconnu : ${id}`);
    return lieu;
  }

  private changerMode(mode: Mode): void {
    this.mode = mode;
    this.ecouteurs.mode(mode, mode === 'zoom' ? this.objetZoome : null);
  }

  /** Se rendre à un lieu marqué, et regarder ce qu'il y a à y voir. */
  allerA(idLieu: string, puisZoomer: ObjetInteractif | null = null): boolean {
    const lieu = this.trouverLieu(idLieu);
    if (this.transition || this.occupeParUnObjet()) return false;
    if (lieu.id === this.lieu?.id && this.mode === 'piece') {
      if (puisZoomer) this.zoomerSur(puisZoomer);
      return true;
    }
    return this.marcherVers(lieu.position, puisZoomer ? puisZoomer.vue.cible : lieu.regard, lieu, puisZoomer);
  }

  /** Marcher jusqu'à un point du sol (ramené là où l'on peut se tenir), en gardant le regard ou en le tournant vers `regard`. */
  allerAuPoint(x: number, z: number, regard: THREE.Vector3 | null = null): boolean {
    if (this.transition || this.occupeParUnObjet()) return false;
    const point = contraindre([x, z], this.niveau.sol, this.niveau.obstacles, RAYON_JOUEUR);
    return this.marcherVers(point, regard, null, null);
  }

  private marcherVers(arrivee: Point, regard: THREE.Vector3 | null, lieu: Lieu | null, puisZoomer: ObjetInteractif | null): boolean {
    if (this.mode !== 'piece' && this.mode !== 'zoom') return false;
    // Sans rien de précis à regarder, on garde la direction du regard ; on le relève seulement
    // s'il plongeait vers le sol (on vient de toucher le sol à ses pieds).
    const r = regard ? this.regardVers(arrivee, regard) : { lacet: this.lacet, tangage: Math.max(this.tangage, TANGAGE_MARCHE) };
    // Le lacet le plus proche de l'actuel : on ne fait pas un tour complet pour rien.
    r.lacet = this.lacet + angleCourt(r.lacet - this.lacet);
    if (this.mode === 'piece' && Math.hypot(arrivee[0] - this.position[0], arrivee[1] - this.position[1]) < 0.08) {
      // Déjà sur place : on tourne seulement la tête.
      this.lieu = lieu;
      this.lacet = r.lacet;
      this.tangage = r.tangage;
      return true;
    }
    const y = this.niveau.hauteurDesYeux;
    const points = chemin(this.position, arrivee, this.niveau.sol, this.niveau.obstacles, RAYON_JOUEUR);
    // Depuis une vue rapprochée, la caméra part de là où elle est, puis suit le trajet.
    const trajet = [this.camera.position.clone(), ...points.slice(1).map((p) => new THREE.Vector3(p[0], y, p[1]))];
    const p1 = new THREE.Vector3();
    const q1 = new THREE.Quaternion();
    this.posePiece(arrivee, r.lacet, r.tangage, p1, q1);
    this.objetZoome = null;
    this.zoomPiece = 1;
    this.zoomEnAttente = puisZoomer;
    this.ecouteurs.geste?.('marcher');
    this.changerMode('deplacement');
    this.lancerTransition(
      p1,
      q1,
      () => {
        this.position = [arrivee[0], arrivee[1]];
        this.lieu = lieu;
        this.lacet = this.lacetLisse = r.lacet;
        this.tangage = this.tangageLisse = r.tangage;
        this.changerMode('piece');
        if (lieu) this.ecouteurs.lieu(lieu.nom);
        this.signaler();
        const suite = this.zoomEnAttente;
        this.zoomEnAttente = null;
        if (suite) this.zoomerSur(suite);
      },
      trajet.length > 2 ? trajet : undefined,
    );
    if (this.transition) this.transition.pas = true;
    return true;
  }

  /** Vrai si l'objet est assez près du joueur pour s'en occuper. */
  private aPortee(objet: ObjetInteractif): boolean {
    if (this.lieu?.id === objet.lieu) return true;
    return Math.hypot(objet.vue.cible.x - this.position[0], objet.vue.cible.z - this.position[1]) < PORTEE;
  }

  /** Vue rapprochée d'un objet (double appui). */
  zoomerSur(objet: ObjetInteractif): boolean {
    if (this.transition || this.occupeParUnObjet() || !objet.actif) return false;
    const refus = objet.ferme?.();
    if (refus) {
      this.ecouteurs.message(refus);
      return false;
    }
    // Déjà en vue rapprochée, tout près : on passe d'un objet à l'autre sans repasser par la pièce.
    const voisin = this.mode === 'zoom' && this.aPortee(objet);
    if (!voisin && (this.mode !== 'piece' || !this.aPortee(objet))) {
      return this.allerA(objet.lieu, objet);
    }
    this.manip = null;
    const v = objet.vue;
    this.objetZoome = objet;
    // Un objet dont on peut faire le tour se regarde d'abord du côté où l'on se tient.
    const depuis = Math.atan2(this.position[0] - v.cible.x, this.position[1] - v.cible.z) / RAD;
    this.azimut = this.azimutLisse = v.azimutLibre >= 180 ? depuis : v.azimut;
    this.hauteur = this.hauteurLisse = v.hauteur;
    this.distance = this.distanceLisse = v.distance;
    const p1 = new THREE.Vector3();
    const q1 = new THREE.Quaternion();
    this.poseZoom(objet, this.azimut, v.hauteur, v.distance, p1, q1);
    this.changerMode('deplacement');
    this.lancerTransition(p1, q1, () => {
      this.changerMode('zoom');
      this.ecouteurs.geste?.('zoomer');
      this.montrerAstuce();
      objet.surZoom?.(this.moteur);
    });
    return true;
  }

  /** Quitter la vue rapprochée. */
  retour(): void {
    if (this.transition || this.occupeParUnObjet() || this.mode !== 'zoom' || !this.objetZoome) return;
    const objet = this.objetZoome;
    // Un objet rangé dans un meuble : on revient d'abord à la vue du meuble.
    const contenant = objet.dans ? this.niveau.objets.find((o) => o.id === objet.dans) : undefined;
    if (contenant?.actif && this.zoomerSur(contenant)) return;
    const r = this.regardVers(this.position, objet.vue.cible);
    const p1 = new THREE.Vector3();
    const q1 = new THREE.Quaternion();
    this.posePiece(this.position, r.lacet, r.tangage, p1, q1);
    this.zoomPiece = 1;
    this.manip = null;
    this.changerMode('deplacement');
    this.objetZoome = null;
    this.lancerTransition(p1, q1, () => {
      this.lacet = this.lacetLisse = r.lacet;
      this.tangage = this.tangageLisse = r.tangage;
      this.changerMode('piece');
    });
  }

  /** Vrai tant qu'un objet est tenu devant les yeux ou emporté sous le doigt. */
  private occupeParUnObjet(): boolean {
    return this.tenu !== null || this.montre !== null || this.porte !== null;
  }

  /** Bouton Retour (ou Échap) : range d'abord l'objet tenu, puis quitte la vue rapprochée, puis referme le sac. */
  revenir(): void {
    if (this.porte) this.deposer(null);
    else if (this.tenu || this.montre) this.terminerExamen();
    else if (this.mode === 'zoom') {
      this.ecouteurs.geste?.('retour');
      this.retour();
    } else this.fermerSac();
  }

  allumer(allume: boolean, immediat = false): void {
    this.lumiereCible = allume ? 1 : 0;
    if (immediat) {
      this.lumiere = this.lumiereCible;
      this.appliquerLumiere();
    } else {
      this.signaler();
    }
  }

  lumiereAllumee(): boolean {
    return this.lumiereCible > 0.5;
  }

  private appliquerLumiere(): void {
    this.niveau.reglerLumiere(this.lumiere);
    this.scene.environmentIntensity = THREE.MathUtils.lerp(0.12, 0.4, this.lumiere);
  }

  /** Remet tout le niveau dans son état de départ (décor, sac, lumière, temps). */
  recommencer(): void {
    this.lancer(null);
  }

  // ---------- Partie : lancer, reprendre, enregistrer ----------

  /** Reconstruit le niveau, puis reprend la partie donnée (ou repart du début). */
  lancer(partie: Partie | null): void {
    this.chargerNiveau();
    if (partie) {
      this.appliquer(partie.etat);
      this.temps = partie.temps;
      this.indices = partie.indices;
      this.paliers = { ...(partie.paliers ?? {}) };
      this.position = contraindre(partie.position, this.niveau.sol, this.niveau.obstacles, RAYON_JOUEUR);
      this.positionLisse = null;
      this.lieu = this.niveau.lieux.find((l) => Math.hypot(l.position[0] - this.position[0], l.position[1] - this.position[1]) < 0.06) ?? null;
      this.lacet = this.lacetLisse = partie.lacet;
      this.tangage = this.tangageLisse = limiter(partie.tangage, TANGAGE_MIN, TANGAGE_MAX);
      this.posePiece(this.position, this.lacet, this.tangage, this.camera.position, this.camera.quaternion);
    }
    this.apresChargement();
  }

  /** Menu de test : saute à une étape du niveau (le temps et les indices déjà demandés sont gardés). */
  sauterA(idEtape: string): boolean {
    const etape = this.niveau.etapes.find((e) => e.id === idEtape);
    if (!etape) return false;
    const temps = this.temps;
    const indices = this.indices;
    const paliers = this.paliers;
    this.chargerNiveau();
    this.appliquer(etape.etat);
    this.temps = temps;
    this.indices = indices;
    this.paliers = paliers;
    this.apresChargement();
    this.signaler();
    return true;
  }

  private apresChargement(): void {
    this.changerMode('piece');
    this.ecouteurs.examen(null);
    this.notifierSac();
    this.ecouteurs.carnet(this.etatCarnet(), null);
  }

  /** Le temps ne court que pendant qu'on joue (pas à l'accueil ni en pause). */
  suspendre(arret: boolean): void {
    this.chrono = !arret;
    this.sons.ambiance(!arret);
  }

  /** L'état du niveau, tel qu'on peut le remettre plus tard. */
  etatNiveau(): EtatNiveau {
    return {
      sac: [...this.sac],
      pieces: Object.fromEntries(this.niveau.pieces.map((p) => [p.id, this.valeurPiece(p, true)])),
      lumiere: this.lumiereAllumee(),
      carnet: [...this.carnet],
      propre: this.niveau.sauver(),
    };
  }

  partie(): Partie {
    let lacet = this.lacet;
    let tangage = this.tangage;
    if (this.objetZoome) {
      const r = this.regardVers(this.position, this.objetZoome.vue.cible);
      lacet = r.lacet;
      tangage = r.tangage;
    }
    return {
      etat: this.etatNiveau(),
      position: [this.position[0], this.position[1]],
      lacet,
      tangage,
      temps: Math.round(this.temps * 10) / 10,
      indices: this.indices,
      paliers: { ...this.paliers },
    };
  }

  private valeurPiece(p: Piece, voulue = false): number {
    if (p.type === 'glissiere') return voulue ? (p.cible > 0.5 ? 1 : 0) : p.ouverture;
    if (p.type === 'bascule') return p.etat ? 1 : 0;
    if (p.type === 'rotatif') return p.cran;
    return p.pris ? 1 : 0;
  }

  /** Remet les pièces, le sac, le carnet et la lumière comme dans l'état donné (sans animation). */
  private appliquer(etat: EtatNiveau): void {
    for (const piece of this.niveau.pieces) {
      const v = etat.pieces[piece.id];
      if (v === undefined) continue;
      if (piece.type === 'glissiere') {
        piece.ouverture = piece.cible = v > 0.5 ? 1 : 0;
        this.poserGlissiere(piece);
      } else if (piece.type === 'bascule') {
        piece.etat = v > 0.5;
        piece.valeur = piece.etat ? 1 : 0;
        piece.objet.rotation[piece.axe] = piece.angles[piece.etat ? 1 : 0];
      } else if (piece.type === 'rotatif') {
        piece.cran = ((Math.round(v) % piece.crans) + piece.crans) % piece.crans;
        piece.angle = piece.angleCible = (piece.cran * 2 * Math.PI) / piece.crans;
        this.poserRotatif(piece);
      } else if (v > 0.5 && piece.article) {
        piece.objet.removeFromParent();
        this.marquerPris(piece);
      }
    }
    this.sac = etat.sac.filter((id) => this.niveau.articles.some((a) => a.id === id));
    this.carnet = etat.carnet.filter((id) => this.niveau.carnet.some((e) => e.id === id));
    this.niveau.restaurer(etat.propre);
    this.allumer(etat.lumiere, true);
  }

  /** L'objet a quitté le décor : son emplacement n'a plus de vue rapprochée. */
  private marquerPris(piece: Ramassable): void {
    piece.pris = true;
    const proprietaire = this.niveau.objets.find((o) => o.id === piece.proprietaire);
    if (proprietaire && proprietaire.objet === piece.objet) {
      proprietaire.actif = false;
      if (proprietaire.zone) proprietaire.zone.visible = false;
    }
  }

  private signaler(): void {
    if (!this.termine) this.ecouteurs.changement();
  }

  // ---------- Carnet ----------

  private etatCarnet(): EntreeCarnet[] {
    return this.carnet.map((id) => this.niveau.carnet.find((e) => e.id === id)!).filter(Boolean);
  }

  private noter(id: string): void {
    const entree = this.niveau.carnet.find((e) => e.id === id);
    if (!entree || this.carnet.includes(id) || this.termine) return;
    this.carnet.push(id);
    this.sons.jouer('note');
    this.ecouteurs.carnet(this.etatCarnet(), entree);
    this.signaler();
  }

  private azimutDe(idObjet: string): number {
    const objet = this.niveau.objets.find((o) => o.id === idObjet);
    if (!objet) return 0;
    const brut =
      this.mode === 'zoom' && this.objetZoome === objet
        ? this.azimut
        : Math.atan2(this.position[0] - objet.vue.cible.x, this.position[1] - objet.vue.cible.z) / RAD;
    return brut - Math.round(brut / 360) * 360;
  }

  // ---------- Scène de fin ----------

  /** La porte s'ouvre : on se place devant, on la regarde s'ouvrir, puis on avance au travers. */
  /** Vrai une fois le niveau réussi : la scène de fin, puis le choix d'une porte. */
  private get termine(): boolean {
    return this.mode === 'fin' || this.mode === 'portes' || this.mode === 'entree';
  }

  /** La phrase qui attend le joueur après la sortie (`null` : le niveau n'a pas de suite). */
  suite(): string | null {
    return this.niveau.suite?.texte ?? null;
  }

  /** Après la scène de fin : le joueur se retrouve devant les portes de la suite, et en choisit une. */
  versLesPortes(): boolean {
    const suite = this.niveau.suite;
    if (this.mode !== 'fin' || !this.fini || !suite || this.transition) return false;
    this.position = [suite.position[0], suite.position[1]];
    this.positionLisse = null;
    const r = this.regardVers(this.position, suite.regard);
    this.lacet = this.lacetLisse = r.lacet;
    this.tangage = this.tangageLisse = r.tangage;
    this.changerMode('portes');
    this.ecouteurs.message('Deux portes. Laquelle choisir ?');
    return true;
  }

  /** Le joueur pousse une des portes de la suite : bloquée, ou vers un niveau. */
  choisirPorte(id: string): boolean {
    const porte = this.niveau.suite?.portes.find((p) => p.id === id);
    if (this.mode !== 'portes' || !porte) return false;
    if (porte.niveau === null) {
      this.ecouteurs.message(`La porte « ${porte.nom} » est fermée à clé.`);
      this.sons.jouer('refus');
      return false;
    }
    this.sons.jouer('porte');
    this.ecouteurs.porte?.({ nom: porte.nom, niveau: porte.niveau });
    return true;
  }

  // ---------- Scène d'entrée d'un niveau ----------

  /**
   * Joue l'entrée d'un niveau : le niveau en cours s'efface, la caméra suit les plans de la scène,
   * puis `fin` est appelé (la dernière image reste à l'écran). Possible seulement une fois le niveau réussi.
   */
  jouerEntree(scene: Entree, fin: () => void): boolean {
    if (!this.fini || (this.mode !== 'fin' && this.mode !== 'portes')) return false;
    this.transition = null;
    this.zoomPiece = 1;
    this.niveau.groupe.visible = false;
    this.scene.add(scene.groupe);
    this.scene.environmentIntensity = scene.reflets;
    if (scene.brume) this.scene.fog = new THREE.Fog(scene.brume.couleur, scene.brume.pres, scene.brume.loin);
    this.entree = { scene, t: 0, finie: false, fin };
    scene.avancer?.(0);
    this.camera.position.copy(scene.depart.position);
    this.camera.lookAt(scene.depart.regard);
    this.changerMode('entree');
    return true;
  }

  private avancerEntree(dt: number): void {
    const e = this.entree;
    if (!e) return;
    const avant = e.t;
    e.t += dt;
    for (const son of e.scene.sons ?? []) if (son.a >= avant && son.a < e.t) this.sons.jouer(son.nom);
    e.scene.avancer?.(e.t);
    let debut = 0;
    let de = e.scene.depart;
    let enRoute = false;
    for (const plan of e.scene.plans) {
      if (e.t < debut + plan.duree) {
        const a = adoucir((e.t - debut) / plan.duree);
        this.camera.position.lerpVectors(de.position, plan.position, a);
        this.regardEntree.lerpVectors(de.regard, plan.regard, a);
        enRoute = true;
        break;
      }
      debut += plan.duree;
      de = plan;
    }
    if (!enRoute) {
      this.camera.position.copy(de.position);
      this.regardEntree.copy(de.regard);
    }
    this.camera.lookAt(this.regardEntree);
    if (!enRoute && !e.finie) {
      e.finie = true;
      e.fin();
    }
  }

  /** Range le décor de la scène d'entrée et rend la main au niveau. */
  private quitterEntree(): void {
    if (!this.entree) return;
    this.scene.remove(this.entree.scene.groupe);
    liberer(this.entree.scene.groupe);
    this.scene.fog = null;
    this.entree = null;
    if (this.niveau) this.niveau.groupe.visible = true;
  }

  private porteSous(x: number, y: number): string | null {
    const ndc = new THREE.Vector2((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    this.rayon.setFromCamera(ndc, this.camera);
    for (const touche of this.rayon.intersectObject(this.niveau.groupe, true)) {
      if (!estVisible(touche.object)) continue;
      for (let o: THREE.Object3D | null = touche.object; o; o = o.parent) {
        if (o.userData.porteSuivante) return o.userData.porteSuivante as string;
      }
      return null;
    }
    return null;
  }

  private finir(): void {
    if (this.termine) return;
    const s = this.niveau.sortie;
    if (this.montre || this.porte) {
      this.montre = null;
      this.porte = null;
      this.examen.vider();
      this.ecouteurs.examen(null);
    }
    this.sacOuvert = false;
    this.manip = null;
    this.transition = null;
    this.zoomEnAttente = null;
    this.objetZoome = null;
    this.zoomPiece = 1;
    this.changerMode('fin');
    this.notifierSac();
    const y = this.niveau.hauteurDesYeux;
    const r0 = this.regardVers(s.depart, s.regard);
    r0.lacet = this.lacet + angleCourt(r0.lacet - this.lacet);
    const p0 = new THREE.Vector3();
    const q0 = new THREE.Quaternion();
    this.posePiece(s.depart, r0.lacet, r0.tangage, p0, q0);
    // À l'arrivée, on regarde droit devant soi.
    const devant = new THREE.Vector3(2 * s.arrivee[0] - s.depart[0], y, 2 * s.arrivee[1] - s.depart[1]);
    const r1 = this.regardVers(s.arrivee, devant);
    r1.lacet = r0.lacet + angleCourt(r1.lacet - r0.lacet);
    const p1 = new THREE.Vector3();
    const q1 = new THREE.Quaternion();
    this.posePiece(s.arrivee, r1.lacet, r1.tangage, p1, q1);
    const avancer = (): void => {
      this.lancerTransition(
        p1,
        q1,
        () => {
          this.position = [s.arrivee[0], s.arrivee[1]];
          this.lacet = this.lacetLisse = r1.lacet;
          this.tangage = this.tangageLisse = r1.tangage;
          this.fini = true;
          this.sons.jouer('succes');
          this.ecouteurs.fin({ temps: Math.round(this.temps), indices: this.indices });
        },
        undefined,
        3.2,
      );
    };
    this.lancerTransition(
      p0,
      q0,
      () => {
        this.position = [s.depart[0], s.depart[1]];
        this.lieu = null;
        this.lacet = this.lacetLisse = r0.lacet;
        this.tangage = this.tangageLisse = r0.tangage;
        // Un temps d'arrêt : la porte finit de s'ouvrir.
        this.lancerTransition(p0.clone(), q0.clone(), avancer, undefined, 0.9);
      },
      undefined,
      1.4,
    );
  }

  // ---------- Gestes ----------

  private debutGlisser(x: number, y: number): void {
    this.manip = null;
    if (this.transition || this.porte || this.entree) return;
    if (this.tenu || this.montre) {
      // Le geste part de l'objet tenu : on l'emporte. Parti d'à côté, il le fera tourner.
      const article = this.tenu ? this.tenu.article : this.montre;
      const marge = 44 / Math.max(1, window.innerHeight);
      const nx = (x / window.innerWidth) * 2 - 1;
      const ny = -(y / window.innerHeight) * 2 + 1;
      if (article && !this.examen.occupe && this.examen.surObjet(nx, ny, marge)) this.emporter(article, x, y);
      return;
    }
    if (this.mode !== 'zoom') return;
    const piece = this.viserPiece(x, y, true);
    if (!piece) return;
    if (piece.type === 'glissiere') {
      // Le tiroir suit le doigt le long de sa course, telle qu'on la voit à l'écran.
      const parent = piece.objet.parent!;
      const a = this.versEcran(parent.localToWorld(piece.fermee.clone()));
      const b = this.versEcran(parent.localToWorld(piece.fermee.clone().addScaledVector(piece.axe, piece.course)));
      const vx = b.x - a.x;
      const vy = b.y - a.y;
      const l2 = vx * vx + vy * vy;
      if (l2 > 400) this.manip = { type: 'glissiere', piece, vx, vy, l2 };
    } else if (piece.type === 'bascule') {
      this.manip = { type: 'bascule', piece, cumul: 0, fait: false };
    } else if (piece.type === 'rotatif') {
      const centre = piece.objet.getWorldPosition(new THREE.Vector3());
      const axe = new THREE.Vector3(piece.axe === 'x' ? 1 : 0, piece.axe === 'y' ? 1 : 0, piece.axe === 'z' ? 1 : 0)
        .transformDirection(piece.objet.parent!.matrixWorld);
      const c = this.versEcran(centre);
      const sens = axe.dot(this.camera.position.clone().sub(centre)) >= 0 ? 1 : -1;
      this.manip = { type: 'rotatif', piece, cx: c.x, cy: c.y, dernier: Math.atan2(y - c.y, x - c.x), sens };
    }
  }

  private glisser(dx: number, dy: number, x: number, y: number): void {
    if (this.porte) {
      this.porte.x = x;
      this.porte.y = y;
      this.examen.porter((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
      return;
    }
    if (this.transition) return;
    if (this.tenu || this.montre) {
      this.examen.tourner(dx, dy);
      return;
    }
    const m = this.manip;
    if (m) {
      if (m.type === 'glissiere') {
        const o = limiter(m.piece.ouverture + (dx * m.vx + dy * m.vy) / m.l2, 0, 1);
        m.piece.ouverture = m.piece.cible = o;
        this.poserGlissiere(m.piece);
      } else if (m.type === 'bascule') {
        m.cumul += dy;
        if (!m.fait && Math.abs(m.cumul) > 22) {
          m.fait = true;
          this.agir(m.piece);
        }
      } else {
        const angle = Math.atan2(y - m.cy, x - m.cx);
        let d = angle - m.dernier;
        if (d > Math.PI) d -= 2 * Math.PI;
        if (d < -Math.PI) d += 2 * Math.PI;
        m.dernier = angle;
        // À l'écran, l'axe vertical descend : le sens de rotation est inversé.
        m.piece.angle = m.piece.angleCible = m.piece.angle - d * m.sens;
        this.poserRotatif(m.piece);
      }
      return;
    }
    if (this.mode === 'piece' || this.mode === 'portes') {
      const k = (this.camera.fov * RAD) / Math.max(1, window.innerHeight);
      this.lacet += dx * k;
      this.tangage = limiter(this.tangage + dy * k, TANGAGE_MIN, TANGAGE_MAX);
      // Le joueur a compris comment regarder autour de lui quand il a tourné la tête pour de bon.
      this.regardGlisse += Math.abs(dx) + Math.abs(dy);
      if (this.regardGlisse > 160) {
        this.regardGlisse = 0;
        this.ecouteurs.geste?.('regarder');
      }
    } else if (this.mode === 'zoom' && this.objetZoome) {
      const v = this.objetZoome.vue;
      const k = 220 / Math.max(320, Math.min(window.innerWidth, window.innerHeight));
      this.azimut -= dx * k * 0.5;
      if (v.azimutLibre < 180) this.azimut = limiter(this.azimut, v.azimut - v.azimutLibre, v.azimut + v.azimutLibre);
      this.hauteur = limiter(this.hauteur - dy * k * 0.4, v.hauteurMin, v.hauteurMax);
      this.regardGlisse += Math.abs(dx) + Math.abs(dy);
      if (this.regardGlisse > 120) {
        this.regardGlisse = 0;
        this.ecouteurs.geste?.('approcher');
      }
    }
  }

  private finGlisser(): void {
    if (this.porte) {
      this.deposer([this.porte.x, this.porte.y]);
      return;
    }
    const m = this.manip;
    this.manip = null;
    if (!m) return;
    if (m.type === 'glissiere') {
      // Lâché à mi-course : le tiroir finit tout seul sa course.
      m.piece.cible = m.piece.ouverture > 0.5 ? 1 : 0;
      if (m.piece.ouverture === m.piece.cible) this.finGlissiere(m.piece);
    } else if (m.type === 'rotatif') {
      const pas = (2 * Math.PI) / m.piece.crans;
      const tours = Math.round(m.piece.angle / pas);
      m.piece.angleCible = tours * pas;
      const cran = ((tours % m.piece.crans) + m.piece.crans) % m.piece.crans;
      if (cran !== m.piece.cran) {
        m.piece.cran = cran;
        this.declic('leger', 'cran');
        m.piece.surCran?.(cran, this.moteur);
        this.signaler();
      }
    }
  }

  /** Quelques pas en arrière, dos au regard, sans traverser ni mur ni meuble. */
  private reculer(distance: number): void {
    const camera = this.positionLisse ?? this.position;
    const avance = Math.hypot(this.position[0] - camera[0], this.position[1] - camera[1]);
    const d = Math.min(distance, RECUL_EN_ATTENTE - avance);
    if (d < 0.005) return;
    const voulu: Point = [this.position[0] + Math.sin(this.lacet) * d, this.position[1] + Math.cos(this.lacet) * d];
    const p = contraindre(voulu, this.niveau.sol, this.niveau.obstacles, RAYON_JOUEUR);
    const fait = Math.hypot(p[0] - this.position[0], p[1] - this.position[1]);
    if (fait < 0.01) return;
    this.position = p;
    // Loin de son point de vue, on n'est plus « au » lieu : ses objets redeviennent à portée par la distance seule.
    if (this.lieu && Math.hypot(p[0] - this.lieu.position[0], p[1] - this.lieu.position[1]) > 0.6) this.lieu = null;
    this.reculCumule += fait;
    if (this.reculCumule > 0.5) {
      this.reculCumule = 0;
      this.sons.jouer('pas');
    }
    this.signaler();
  }

  private zoomer(facteur: number): void {
    if (this.transition || this.porte || this.entree) return;
    if (this.tenu || this.montre) {
      this.examen.zoomer(facteur);
      return;
    }
    if (this.mode === 'piece') {
      const avant = this.zoomPiece;
      this.zoomPiece = limiter(avant * facteur, 1, ZOOM_PIECE_MAX);
      // La vue est déjà au plus large et on dézoome encore : on recule pour voir plus large.
      if (facteur < 1 && avant <= 1.0001) this.reculer(-Math.log(facteur) * RECUL_PAR_DEZOOM);
    } else if (this.mode === 'zoom' && this.objetZoome) {
      const v = this.objetZoome.vue;
      const voulue = this.distance / facteur;
      if (facteur > 1) this.ecouteurs.geste?.('approcher');
      this.distance = limiter(voulue, v.distanceMin, v.distanceMax);
      // On continue d'écarter la vue alors qu'elle est déjà au plus large :
      // c'est qu'on veut ressortir dans la pièce.
      const t = performance.now();
      if (t - this.dernierDezoom > 700 || facteur >= 1) this.depassement = 1;
      if (facteur < 1 && voulue > v.distanceMax) {
        this.dernierDezoom = t;
        this.depassement *= voulue / v.distanceMax;
        if (this.depassement > SORTIE_PAR_DEZOOM) {
          this.depassement = 1;
          this.ecouteurs.geste?.('retour');
          this.retour();
        }
      }
    }
  }

  private viser(x: number, y: number, sauf: ObjetInteractif | null = null): { objet?: ObjetInteractif; lieu?: string; sol?: THREE.Vector3; decor?: { point: THREE.Vector3; normale: THREE.Vector3 | null } } {
    const ndc = new THREE.Vector2((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    this.rayon.setFromCamera(ndc, this.camera);
    const touches = this.rayon.intersectObject(this.niveau.groupe, true);
    for (const touche of touches) {
      let o: THREE.Object3D | null = touche.object;
      if (!estVisible(o)) continue;
      // On regarde à travers l'objet `sauf` (le meuble dont on cherche le contenu).
      let traverse = false;
      while (o && !traverse) {
        if (o.userData.interactif) {
          if (sauf && o.userData.interactif === sauf.id) traverse = true;
          else {
            const objet = this.niveau.objets.find((i) => i.id === o!.userData.interactif);
            if (objet?.actif) return { objet };
          }
        }
        if (!traverse && o.userData.lieu) return { lieu: o.userData.lieu as string };
        o = o.parent;
      }
      if (traverse) continue;
      if (touche.object.name === 'sol') return { sol: touche.point };
      if (touche.object.name === 'plafond') return {};
      // Un mur ou un élément du décor sans rien de particulier : on peut aller le voir de près.
      const normale = touche.face ? touche.face.normal.clone().transformDirection(touche.object.matrixWorld) : null;
      return { decor: { point: touche.point, normale } };
    }
    return {};
  }

  /** Se placer devant un point d'un mur ou du décor, et le regarder. */
  private approcher(point: THREE.Vector3, normale: THREE.Vector3 | null): void {
    // On recule face à la surface touchée ; si elle est à plat (dessus d'un meuble), vers soi.
    const d = new THREE.Vector2(normale?.x ?? 0, normale?.z ?? 0);
    if (d.length() < 0.5) d.set(this.position[0] - point.x, this.position[1] - point.z);
    if (d.length() < 0.01) d.set(0, 1);
    d.normalize().multiplyScalar(RECUL_DECOR);
    this.allerAuPoint(point.x + d.x, point.z + d.y, point);
  }

  /** Pièces de l'objet regardé de près qui se trouvent sous le doigt, de la plus proche à la plus lointaine. */
  private piecesSous(x: number, y: number): Piece[] {
    if (!this.objetZoome) return [];
    const ndc = new THREE.Vector2((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    this.rayon.setFromCamera(ndc, this.camera);
    const trouvees: Piece[] = [];
    for (const touche of this.rayon.intersectObject(this.niveau.groupe, true)) {
      if (!estVisible(touche.object)) continue;
      let piece: Piece | undefined;
      for (let o: THREE.Object3D | null = touche.object; o && !piece; o = o.parent) {
        if (o.userData.piece) piece = this.pieces.get(o.userData.piece as string);
      }
      if (!piece) {
        // Une surface pleine du décor cache ce qui est derrière elle (pas une vitre, ni une zone de touche).
        const mat = (touche.object as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        const pleine = !touche.object.userData.zoneDeTouche && mat && !Array.isArray(mat) && mat.visible && !mat.transparent;
        if (pleine) break;
        continue;
      }
      if (piece.proprietaire === this.objetZoome.id && !trouvees.includes(piece)) trouvees.push(piece);
    }
    return trouvees;
  }

  /** Pièce de l'objet regardé de près qui se trouve sous le doigt. */
  private viserPiece(x: number, y: number, manipulable = false): Piece | null {
    let premiere: Piece | null = null;
    for (const piece of this.piecesSous(x, y)) {
      if (!this.estDisponible(piece)) continue;
      if (manipulable) {
        if (piece.type !== 'ramassable') return piece;
        continue;
      }
      // Un objet à prendre passe avant le tiroir qui le contient.
      if (piece.type === 'ramassable') return piece;
      premiere ??= piece;
    }
    return premiere;
  }

  /** Ce que dit la pièce touchée quand elle est bloquée (tiroir verrouillé, manivelle sans roues…). */
  private refusSous(x: number, y: number): string | null {
    for (const piece of this.piecesSous(x, y)) {
      if (piece.type === 'ramassable' && piece.pris) continue;
      if (this.estDisponible(piece)) return null;
      const refus = piece.refus?.();
      if (refus) return refus;
    }
    return null;
  }

  private estDisponible(piece: Piece): boolean {
    if (piece.type === 'ramassable' && piece.pris) return false;
    return piece.disponible ? piece.disponible() : true;
  }

  private appui(x: number, y: number): void {
    if (this.entree) return;
    if (this.mode === 'portes') {
      const porte = this.porteSous(x, y);
      if (porte) this.choisirPorte(porte);
      return;
    }
    if (this.transition || this.occupeParUnObjet()) return;
    if (this.mode === 'zoom') {
      const piece = this.viserPiece(x, y);
      if (piece) {
        this.agir(piece);
      } else {
        const refus = this.refusSous(x, y);
        if (refus) this.ecouteurs.message(refus);
        else if (this.objetZoome) {
          // Rien à manipuler sous le doigt : peut-être un objet rangé dans ce meuble, qu'on va voir de près.
          const contenu = this.viser(x, y, this.objetZoome).objet;
          if (contenu && contenu.dans === this.objetZoome.id) this.zoomerSur(contenu);
        }
      }
      return;
    }
    if (this.mode !== 'piece') return;
    const vise = this.viser(x, y);
    if (vise.objet) {
      this.dernierObjetTouche = { objet: vise.objet, t: performance.now() };
      if (!this.aPortee(vise.objet)) {
        this.allerA(vise.objet.lieu);
      } else if (this.astucesRestantes > 0) {
        this.astucesRestantes--;
        this.ecouteurs.message('Double appui pour regarder de plus près.');
      }
    } else {
      this.dernierObjetTouche = null;
      if (vise.lieu) this.allerA(vise.lieu);
      else if (vise.sol) this.allerAuPoint(vise.sol.x, vise.sol.z);
      else if (vise.decor) this.approcher(vise.decor.point, vise.decor.normale);
    }
  }

  private doubleAppui(x: number, y: number): void {
    if (this.occupeParUnObjet()) return;
    // Le premier appui a peut-être déjà lancé le déplacement vers l'objet.
    const recent = this.dernierObjetTouche && performance.now() - this.dernierObjetTouche.t < 700 ? this.dernierObjetTouche.objet : null;
    if (this.mode === 'deplacement' && recent && !this.objetZoome) {
      this.zoomEnAttente = recent;
      return;
    }
    if (this.mode !== 'piece' || this.transition) return;
    const vise = this.viser(x, y);
    const objet = vise.objet ?? recent;
    if (objet) this.zoomerSur(objet);
    else if (vise.lieu) this.allerA(vise.lieu);
    else if (vise.sol) this.allerAuPoint(vise.sol.x, vise.sol.z);
    else if (vise.decor) this.approcher(vise.decor.point, vise.decor.normale);
  }

  // ---------- Pièces qu'on manipule ----------

  /** Appui sur une pièce : le tiroir s'ouvre, la manette bascule, l'anneau avance d'un cran, l'objet se prend. */
  agir(piece: Piece): void {
    if (!this.estDisponible(piece)) return;
    if (piece.type === 'glissiere') {
      piece.cible = piece.cible > 0.5 ? 0 : 1;
      this.sons.jouer('tiroir');
    } else if (piece.type === 'bascule') {
      piece.etat = !piece.etat;
      this.declic('fort');
      piece.surBascule?.(piece.etat, this.moteur);
      this.montrerAstuce();
      this.signaler();
    } else if (piece.type === 'rotatif') {
      piece.cran = (piece.cran + 1) % piece.crans;
      piece.angleCible += (2 * Math.PI) / piece.crans;
      this.declic('leger', 'cran');
      piece.surCran?.(piece.cran, this.moteur);
      this.signaler();
    } else {
      this.prendre(piece);
    }
  }

  private poserGlissiere(piece: Glissiere): void {
    piece.objet.position.copy(piece.fermee).addScaledVector(piece.axe, piece.course * piece.ouverture);
  }

  private poserRotatif(piece: Rotatif): void {
    piece.objet.rotation[piece.axe] = piece.angle;
  }

  private finGlissiere(piece: Glissiere): void {
    this.declic('leger');
    piece.surFin?.(piece.ouverture > 0.5, this.moteur);
    this.montrerAstuce();
    this.signaler();
  }

  private animerPieces(dt: number): void {
    for (const piece of this.niveau.pieces) {
      if (piece.type === 'glissiere') {
        if (piece.ouverture === piece.cible || this.manip?.piece === piece) continue;
        const pas = dt / 0.38;
        piece.ouverture =
          piece.cible > piece.ouverture ? Math.min(piece.cible, piece.ouverture + pas) : Math.max(piece.cible, piece.ouverture - pas);
        this.poserGlissiere(piece);
        if (piece.ouverture === piece.cible) this.finGlissiere(piece);
      } else if (piece.type === 'bascule') {
        const cible = piece.etat ? 1 : 0;
        if (piece.valeur === cible) continue;
        const pas = dt / 0.16;
        piece.valeur = cible > piece.valeur ? Math.min(cible, piece.valeur + pas) : Math.max(cible, piece.valeur - pas);
        piece.objet.rotation[piece.axe] = THREE.MathUtils.lerp(piece.angles[0], piece.angles[1], adoucir(piece.valeur));
      } else if (piece.type === 'rotatif') {
        if (piece.angle === piece.angleCible || this.manip?.piece === piece) continue;
        const reste = piece.angleCible - piece.angle;
        piece.angle = Math.abs(reste) < 0.002 ? piece.angleCible : piece.angle + reste * (1 - Math.exp(-dt * 18));
        this.poserRotatif(piece);
      }
    }
  }

  /** Un mécanisme s'enclenche : un bruit sec, et une petite vibration (sans effet sur ordinateur). */
  private declic(force: 'leger' | 'fort' = 'leger', son: NomSon = force === 'fort' ? 'clac' : 'declic'): void {
    this.sons.jouer(son);
    try {
      navigator.vibrate?.(force === 'fort' ? [22, 45, 30] : 14);
    } catch {
      // Appareil sans vibreur : rien à faire.
    }
  }

  /** Phrase d'aide de l'objet regardé de près (chaque phrase est montrée deux fois au plus). */
  private montrerAstuce(): void {
    if (this.mode !== 'zoom' || !this.objetZoome || this.occupeParUnObjet()) return;
    const texte = this.objetZoome.astuce?.();
    if (!texte) return;
    const vues = this.astucesVues.get(texte) ?? 0;
    if (vues >= 2) return;
    this.astucesVues.set(texte, vues + 1);
    this.ecouteurs.message(texte);
  }

  // ---------- Objet tenu devant les yeux ----------

  /** Une phrase d'aide sur un geste, montrée deux fois au plus. */
  private conseiller(cle: string, texte: string): void {
    const vues = this.astucesVues.get(cle) ?? 0;
    if (vues >= 2) return;
    this.astucesVues.set(cle, vues + 1);
    this.ecouteurs.message(texte);
  }

  private prendre(piece: Ramassable): void {
    if (this.transition || this.occupeParUnObjet() || this.examen.occupe) return;
    this.tenu = piece;
    this.manip = null;
    this.examen.prendre(piece.objet, this.camera);
    this.declic('leger', 'prise');
    this.ecouteurs.examen({ nom: piece.nom, action: piece.article ? 'ranger' : 'reposer' });
    if (piece.article) this.conseiller('emporter', "Fais glisser l'objet pour l'emporter, ou glisse à côté pour le tourner.");
    else this.conseiller('tourner', 'Glisse le doigt pour le faire tourner.');
    piece.surPrise?.(this.moteur);
  }

  /** Fin de l'examen : l'objet part dans le sac (ou y retourne), ou retrouve sa place dans le décor. */
  terminerExamen(): void {
    if (this.montre) {
      this.montre = null;
      // Il file vers l'icône du sac, en bas à gauche.
      this.sons.jouer('range');
      if (this.examen.occupe) this.examen.vider();
      else this.examen.escamoter(-0.86, -0.82, () => undefined);
      this.ecouteurs.examen(null);
      return;
    }
    const piece = this.tenu;
    if (!piece || this.examen.occupe) return;
    if (piece.article) {
      const article = piece.article;
      this.sons.jouer('range', 0.12);
      this.examen.escamoter(-0.86, -0.82, () => {
        this.tenu = null;
        this.marquerPris(piece);
        this.ajouterAuSac(article);
        this.ecouteurs.examen(null);
        this.ecouteurs.message(`${this.article(article).nom} : dans le sac.`);
        this.sortirSiVide();
      });
    } else {
      this.examen.reposer(this.camera, () => {
        this.tenu = null;
        this.sons.jouer('pose');
        this.ecouteurs.examen(null);
      });
    }
  }

  /** Vue rapprochée d'un objet qu'on vient d'emporter : il n'y a plus rien à y faire, on ressort. */
  private sortirSiVide(): void {
    if (this.mode === 'zoom' && this.objetZoome && !this.objetZoome.actif) this.retour();
  }

  /** On attrape l'objet tenu devant les yeux : il suit le doigt jusqu'à l'endroit où l'on veut s'en servir. */
  private emporter(article: string, x: number, y: number): void {
    const piece = this.tenu;
    if (piece) {
      // Pris dans le décor : il appartient désormais au joueur, même s'il ne sert pas tout de suite.
      this.tenu = null;
      this.marquerPris(piece);
      this.examen.adopter();
      this.ajouterAuSac(article);
    }
    this.montre = null;
    this.porte = { article, x, y, nouveau: piece !== null };
    this.examen.porter((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    this.ecouteurs.examen(null);
  }

  /** On lâche l'objet emporté à cet endroit de l'écran (`null` : on renonce). S'il ne sert pas là, il va dans le sac. */
  private deposer(point: [number, number] | null): void {
    const porte = this.porte;
    if (!porte) return;
    this.porte = null;
    const nom = this.article(porte.article).nom;
    let utilise = false;
    if (point && !this.transition && !this.ecouteurs.surLeSac?.(point[0], point[1])) {
      const cible = this.viser(point[0], point[1]).objet;
      if (!cible) {
        if (!porte.nouveau) this.ecouteurs.message("Il n'y a rien à faire ici avec ça.");
      } else if (!this.aPortee(cible)) {
        this.ecouteurs.message("Approche-toi d'abord.");
        this.sons.jouer('refus');
        porte.nouveau = false;
      } else {
        utilise = this.utiliserSur(porte.article, cible.id);
        porte.nouveau = false;
      }
    }
    if (utilise) {
      this.examen.vider();
    } else {
      if (porte.nouveau) this.ecouteurs.message(`${nom} : dans le sac.`);
      this.sons.jouer('range', 0.1);
      this.examen.escamoter(-0.86, -0.82, () => undefined);
    }
    this.sortirSiVide();
  }

  // ---------- Le sac ----------

  private article(id: string): Article {
    const article = this.niveau.articles.find((a) => a.id === id);
    if (!article) throw new Error(`Article inconnu : ${id}`);
    return article;
  }

  private vignette(id: string): string {
    let image = this.vignettes.get(id);
    if (!image) {
      image = this.examen.vignette(this.renderer, this.article(id).creer());
      this.vignettes.set(id, image);
    }
    return image;
  }

  private notifierSac(): void {
    this.ecouteurs.sac({
      articles: this.sac.map((id) => {
        const a = this.article(id);
        return { id, nom: a.nom, description: a.description, vignette: this.vignette(id) };
      }),
      ouvert: this.sacOuvert,
    });
  }

  private ajouterAuSac(id: string): void {
    if (!this.sac.includes(id)) this.sac.push(id);
    this.notifierSac();
    this.signaler();
  }

  /** Met un article dans le sac sans l'avoir trouvé (menu de test). */
  donner(id: string): void {
    this.article(id);
    this.ajouterAuSac(id);
  }

  /**
   * Le sac s'ouvre : un petit cadre au-dessus de l'icône, avec un carré par objet. On continue de jouer à côté.
   * Un objet tenu devant les yeux retourne d'abord à sa place (dans le sac, ou dans le décor).
   */
  ouvrirSac(): void {
    if (this.sacOuvert || this.porte || this.termine) return;
    if (this.tenu || this.montre) {
      if (this.examen.occupe) return;
      this.terminerExamen();
    }
    this.sacOuvert = true;
    this.notifierSac();
  }

  fermerSac(): void {
    if (!this.sacOuvert) return;
    this.sacOuvert = false;
    this.notifierSac();
  }

  /**
   * Appui sur un carré du sac : le sac se referme et l'objet vient devant les yeux.
   * On peut le tourner, ou l'attraper pour l'emporter là où l'on veut s'en servir.
   */
  montrerArticle(id: string, avecEclat = false): boolean {
    if (this.tenu || this.porte || this.termine || !this.sac.includes(id)) return false;
    const a = this.article(id);
    this.montre = id;
    this.manip = null;
    this.sacOuvert = false;
    this.examen.montrer(a.creer(), avecEclat);
    this.notifierSac();
    this.ecouteurs.examen({ nom: a.nom, description: a.description, action: 'remettre' });
    if (!avecEclat) this.conseiller('porter', "Fais glisser l'objet là où tu veux t'en servir.");
    return true;
  }

  /** Glisser un objet du sac sur un autre : s'ils vont ensemble, ils n'en font plus qu'un, qu'on voit aussitôt devant soi. */
  assembler(a: string, b: string): boolean {
    if (this.occupeParUnObjet() || a === b || !this.sac.includes(a) || !this.sac.includes(b)) return false;
    const recette = this.niveau.assemblages.find((r) => (r.a === a && r.b === b) || (r.a === b && r.b === a));
    if (!recette) {
      this.ecouteurs.message('Ces deux objets ne vont pas ensemble.');
      this.sons.jouer('refus');
      return false;
    }
    const place = Math.min(this.sac.indexOf(a), this.sac.indexOf(b));
    this.sac = this.sac.filter((id) => id !== a && id !== b);
    this.sac.splice(place, 0, recette.resultat);
    this.declic('fort', 'assemble');
    this.montrerArticle(recette.resultat, true);
    this.astucesVues.set('porter', (this.astucesVues.get('porter') ?? 0) + 1);
    this.ecouteurs.message(`Tu as assemblé : ${this.article(recette.resultat).nom}. Fais glisser l'objet là où tu veux t'en servir.`);
    this.signaler();
    return true;
  }

  /** Se servir d'un objet du sac sur ce qui se trouve à cet endroit de l'écran (carré du sac glissé sur le décor). */
  utiliserA(idArticle: string, x: number, y: number): boolean {
    if (this.transition || this.occupeParUnObjet() || !this.sac.includes(idArticle)) return false;
    const cible = this.viser(x, y).objet;
    if (!cible) {
      this.ecouteurs.message("Il n'y a rien à faire ici avec ça.");
      return false;
    }
    if (!this.aPortee(cible)) {
      this.ecouteurs.message("Approche-toi d'abord.");
      this.sons.jouer('refus');
      return false;
    }
    return this.utiliserSur(idArticle, cible.id);
  }

  utiliserSur(idArticle: string, idObjet: string): boolean {
    const usage = this.niveau.utilisations.find((u) => u.article === idArticle && u.sur === idObjet);
    if (!usage || !this.sac.includes(idArticle)) {
      this.ecouteurs.message('Ça ne va pas ici.');
      this.sons.jouer('refus');
      return false;
    }
    const refus = usage.refus?.(this.moteur);
    if (refus) {
      this.ecouteurs.message(refus);
      this.sons.jouer('refus');
      return false;
    }
    this.sac = this.sac.filter((id) => id !== idArticle);
    if (this.sac.length === 0) this.sacOuvert = false;
    this.declic('fort', 'pose');
    usage.effet(this.moteur);
    this.notifierSac();
    this.signaler();
    return true;
  }

  // ---------- Indices ----------

  private etatIndice(indice: Indice): EtatIndice {
    const vus = Math.min(3, this.paliers[indice.etape] ?? 0);
    return {
      etape: indice.etape,
      titre: indice.titre,
      vus: indice.paliers.slice(0, vus),
      reste: 3 - vus,
      solutionEnsuite: vus === 2,
      total: this.indices,
    };
  }

  private contexteIndice(): { sac: string[]; lumiere: boolean; regard: string | null } {
    return { sac: [...this.sac], lumiere: this.lumiereAllumee(), regard: this.mode === 'zoom' && this.objetZoome ? this.objetZoome.id : null };
  }

  /** L'aide de l'étape où en est le joueur, avec les pistes qu'il a déjà vues (`null` : plus rien à trouver). */
  indice(): EtatIndice | null {
    if (this.termine) return null;
    const indice = this.niveau.indice(this.contexteIndice());
    return indice ? this.etatIndice(indice) : null;
  }

  /** Le joueur demande la piste suivante de l'étape en cours : elle est comptée. */
  demanderIndice(): EtatIndice | null {
    if (this.termine) return null;
    const indice = this.niveau.indice(this.contexteIndice());
    if (!indice) return null;
    const vus = this.paliers[indice.etape] ?? 0;
    if (vus < 3) {
      this.paliers[indice.etape] = vus + 1;
      this.indices++;
      this.sons.jouer('indice');
      this.signaler();
    }
    return this.etatIndice(indice);
  }

  // ---------- Ce qui est à portée ----------

  private objetsAPortee(): ObjetInteractif[] {
    if (this.mode !== 'piece' || this.tenu || this.montre) return [];
    return this.niveau.objets.filter((o) => o.actif && this.aPortee(o));
  }

  /** En vue rapprochée, ce qu'on peut prendre. */
  private piecesAPrendre(): Ramassable[] {
    if (this.mode !== 'zoom' || !this.objetZoome || this.tenu || this.montre) return [];
    const id = this.objetZoome.id;
    return this.niveau.pieces.filter((p): p is Ramassable => p.type === 'ramassable' && p.proprietaire === id && this.estDisponible(p));
  }

  // ---------- Pour l'interface et les tests ----------

  /** Envoie à l'interface l'état du sac et du carnet (à l'ouverture du jeu). */
  annoncer(): void {
    this.notifierSac();
    this.ecouteurs.carnet(this.etatCarnet(), null);
  }

  listeEtapes(): Etape[] {
    return this.niveau.etapes;
  }

  titreNiveau(): string {
    return this.niveau.titre;
  }

  listeLieux(): Lieu[] {
    return this.niveau.lieux;
  }

  listeObjets(): ObjetInteractif[] {
    return this.niveau.objets;
  }

  etat() {
    return {
      mode: this.mode,
      entree: this.entree ? { t: Math.round(this.entree.t * 10) / 10, finie: this.entree.finie } : null,
      enTransition: this.transition !== null,
      lieu: this.lieu?.id ?? null,
      position: [this.position[0], this.position[1]],
      camera: this.camera.position.toArray(),
      objetZoome: this.objetZoome?.id ?? null,
      lumiere: this.lumiereAllumee(),
      proches: [...this.objetsAPortee().map((o) => o.id), ...this.piecesAPrendre().map((p) => p.id)],
      examen: this.tenu ? this.tenu.id : null,
      examenOccupe: this.examen.occupe,
      sac: [...this.sac],
      montre: this.montre,
      porte: this.porte ? this.porte.article : null,
      sacOuvert: this.sacOuvert,
      pieces: Object.fromEntries(this.niveau.pieces.map((p) => [p.id, this.valeurPiece(p)])),
      carnet: [...this.carnet],
      propre: this.niveau.sauver(),
      temps: this.temps,
      chrono: this.chrono,
      fini: this.fini,
      lacet: this.lacet,
      tangage: this.tangage,
      azimut: this.azimut,
      hauteur: this.hauteur,
      distance: this.distance,
      zoomPiece: this.zoomPiece,
      imagesParSeconde: this.imagesParSeconde,
      ratioPixels: this.ratioPixels,
      qualite: this.qualite,
      ombres: this.ombres,
      indices: this.indices,
      paliers: { ...this.paliers },
      sons: {
        actif: this.sons.estActif(),
        enMarche: this.sons.enMarche(),
        ambiance: this.sons.ambianceEnCours(),
        derniers: [...this.sons.journal],
      },
    };
  }

  listeArticles(): Article[] {
    return this.niveau.articles;
  }

  listePieces(): Piece[] {
    return this.niveau.pieces;
  }

  /** Comme un appui sur la pièce (menu de test et tests). */
  actionner(idPiece: string): void {
    const piece = this.pieces.get(idPiece);
    if (piece) this.agir(piece);
  }

  private versEcran(point: THREE.Vector3): { x: number; y: number } {
    this.camera.updateMatrixWorld();
    const p = point.clone().project(this.camera);
    return { x: ((p.x + 1) / 2) * window.innerWidth, y: ((1 - p.y) / 2) * window.innerHeight };
  }

  /** Position à l'écran d'un objet interactif, d'une pièce, du sol d'un lieu ou d'un point [x, y, z] de la pièce. */
  aLEcran(id: string | [number, number, number]): { x: number; y: number; devant: boolean; derriere: boolean } | null {
    const objet = this.niveau.objets.find((o) => o.id === id);
    const piece = typeof id === 'string' ? this.pieces.get(id) : undefined;
    const lieu = this.niveau.lieux.find((l) => l.id === id);
    const p = new THREE.Vector3();
    if (typeof id !== 'string') p.set(id[0], id[1], id[2]);
    // Un tiroir se désigne par sa façade (son milieu est caché dans le meuble tant qu'il est fermé).
    else if (piece?.type === 'glissiere') piece.objet.getWorldPosition(p);
    else if (piece) p.copy(bornes(piece.objet).centre);
    else if (objet) p.copy(objet.vue.cible);
    else if (lieu) p.set(lieu.position[0], 0, lieu.position[1]);
    else return null;
    this.camera.updateMatrixWorld();
    p.project(this.camera);
    return {
      x: ((p.x + 1) / 2) * window.innerWidth,
      y: ((1 - p.y) / 2) * window.innerHeight,
      devant: p.z < 1 && Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1,
      derriere: p.z >= 1,
    };
  }
}
