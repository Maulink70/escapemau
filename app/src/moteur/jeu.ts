// Moteur du jeu : rendu, caméra (regard à 360°, déplacement de lieu en lieu,
// vue rapprochée qui tourne autour d'un objet), halo des objets interactifs.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { OutlinePass } from 'three/examples/jsm/postprocessing/OutlinePass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { brancherEntrees } from './entrees';
import type { Lieu, Niveau, ObjetInteractif } from '../niveaux/types';

export type Mode = 'piece' | 'deplacement' | 'zoom';

export interface EcouteursJeu {
  message(texte: string): void;
  lieu(nom: string): void;
  mode(mode: Mode, objet: ObjetInteractif | null): void;
}

interface Transition {
  t: number;
  duree: number;
  p0: THREE.Vector3;
  q0: THREE.Quaternion;
  p1: THREE.Vector3;
  q1: THREE.Quaternion;
  fin: () => void;
}

const RAD = Math.PI / 180;
const FOV_PIECE = 58;
const FOV_ZOOM = 42;
const FOV_HORIZONTAL_MIN = 78;
const TANGAGE_MIN = -1.25;
const TANGAGE_MAX = 1.05;
const ZOOM_PIECE_MAX = 2.4;

function adoucir(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function limiter(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/** Un objet caché (lui ou l'un de ses parents) ne doit pas arrêter un appui. */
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
  private halo: OutlinePass;
  private rayon = new THREE.Raycaster();
  private niveau: Niveau;
  private ecouteurs: EcouteursJeu;

  private mode: Mode = 'piece';
  private lieu: Lieu;
  private lacet = 0; // rotation gauche-droite voulue
  private tangage = 0; // rotation haut-bas voulue
  private lacetLisse = 0;
  private tangageLisse = 0;
  private zoomPiece = 1;
  private fovLisse = FOV_PIECE;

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
  private marques = new Map<string, THREE.Group>();
  private matMarque = new THREE.MeshBasicMaterial({ color: 0xe3bf6a, transparent: true, opacity: 0.3, depthWrite: false });
  private astucesRestantes = 3;

  private enMarche = false;
  private dernierTemps = 0;
  private ratioPixels: number;
  private ratioMax: number;
  private tempsImages: number[] = [];
  private imagesParSeconde = 0;

  constructor(canvas: HTMLCanvasElement, niveau: Niveau, ecouteurs: EcouteursJeu) {
    this.niveau = niveau;
    this.ecouteurs = ecouteurs;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.ratioMax = Math.min(window.devicePixelRatio || 1, 2);
    this.ratioPixels = this.ratioMax;

    this.scene.background = new THREE.Color(0x050506);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.environmentIntensity = 0.12;
    this.scene.add(niveau.groupe);
    this.scene.add(this.camera);

    const cible = new THREE.WebGLRenderTarget(4, 4, { samples: 4, type: THREE.HalfFloatType });
    this.composer = new EffectComposer(this.renderer, cible);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.halo = new OutlinePass(new THREE.Vector2(4, 4), this.scene, this.camera);
    this.halo.edgeStrength = 3.2;
    this.halo.edgeGlow = 0.7;
    this.halo.edgeThickness = 2.2;
    this.halo.pulsePeriod = 2.6;
    this.halo.visibleEdgeColor.set(0xffd98a);
    this.halo.hiddenEdgeColor.set(0x5a4520);
    this.composer.addPass(this.halo);
    this.composer.addPass(new OutputPass());

    this.creerMarques();
    this.lieu = this.trouverLieu(niveau.lieuDeDepart);
    this.placerAuLieu(this.lieu);
    this.redimensionner();
    window.addEventListener('resize', () => this.redimensionner());
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) this.dernierTemps = performance.now();
    });

    brancherEntrees(canvas, {
      glisser: (dx, dy) => this.glisser(dx, dy),
      appui: (x, y) => this.appui(x, y),
      doubleAppui: (x, y) => this.doubleAppui(x, y),
      zoomer: (f) => this.zoomer(f),
    });
    this.majHalo();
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

    const k = 1 - Math.exp(-dt * 16);
    if (this.transition) {
      const tr = this.transition;
      tr.t = Math.min(1, tr.t + dt / tr.duree);
      const a = adoucir(tr.t);
      this.camera.position.lerpVectors(tr.p0, tr.p1, a);
      this.camera.quaternion.slerpQuaternions(tr.q0, tr.q1, a);
      if (tr.t >= 1) {
        this.transition = null;
        tr.fin();
      }
    } else if (this.mode === 'zoom' && this.objetZoome) {
      this.azimutLisse += (this.azimut - this.azimutLisse) * k;
      this.hauteurLisse += (this.hauteur - this.hauteurLisse) * k;
      this.distanceLisse += (this.distance - this.distanceLisse) * k;
      this.poseZoom(this.objetZoome, this.azimutLisse, this.hauteurLisse, this.distanceLisse, this.camera.position, this.camera.quaternion);
    } else {
      this.lacetLisse += (this.lacet - this.lacetLisse) * k;
      this.tangageLisse += (this.tangage - this.tangageLisse) * k;
      this.posePiece(this.lieu, this.lacetLisse, this.tangageLisse, this.camera.position, this.camera.quaternion);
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
    // Finesse de l'image adaptée à l'appareil : on baisse si ça saccade.
    if (moyenne > 1 / 32 && this.ratioPixels > 0.75) {
      this.ratioPixels = Math.max(0.75, this.ratioPixels - 0.25);
      this.redimensionner();
    } else if (moyenne < 1 / 55 && this.ratioPixels < this.ratioMax) {
      this.ratioPixels = Math.min(this.ratioMax, this.ratioPixels + 0.125);
      this.redimensionner();
    }
  }

  private redimensionner(): void {
    const l = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setPixelRatio(this.ratioPixels);
    this.renderer.setSize(l, h, false);
    this.composer.setPixelRatio(this.ratioPixels);
    this.composer.setSize(l, h);
    this.camera.aspect = l / h;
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

  private posePiece(lieu: Lieu, lacet: number, tangage: number, p: THREE.Vector3, q: THREE.Quaternion): void {
    p.set(lieu.position[0], this.niveau.hauteurDesYeux, lieu.position[1]);
    q.setFromEuler(new THREE.Euler(tangage, lacet, 0, 'YXZ'));
  }

  private poseZoom(o: ObjetInteractif, azimut: number, hauteur: number, distance: number, p: THREE.Vector3, q: THREE.Quaternion): void {
    const a = azimut * RAD;
    const h = Math.max(0.02, hauteur * RAD);
    p.set(Math.sin(h) * Math.sin(a), Math.cos(h), Math.sin(h) * Math.cos(a)).multiplyScalar(distance).add(o.vue.cible);
    const m = new THREE.Matrix4().lookAt(p, o.vue.cible, new THREE.Vector3(0, 1, 0));
    q.setFromRotationMatrix(m);
  }

  /** Angles pour regarder un point depuis un lieu. */
  private regardVers(lieu: Lieu, cible: THREE.Vector3): { lacet: number; tangage: number } {
    const dx = cible.x - lieu.position[0];
    const dz = cible.z - lieu.position[1];
    const dy = cible.y - this.niveau.hauteurDesYeux;
    return {
      lacet: Math.atan2(-dx, -dz),
      tangage: limiter(Math.atan2(dy, Math.hypot(dx, dz)), TANGAGE_MIN, TANGAGE_MAX),
    };
  }

  private placerAuLieu(lieu: Lieu, cible: THREE.Vector3 = lieu.regard): void {
    const r = this.regardVers(lieu, cible);
    this.lieu = lieu;
    this.lacet = this.lacetLisse = r.lacet;
    this.tangage = this.tangageLisse = r.tangage;
    this.posePiece(lieu, r.lacet, r.tangage, this.camera.position, this.camera.quaternion);
    this.majMarques();
  }

  private lancerTransition(p1: THREE.Vector3, q1: THREE.Quaternion, fin: () => void): void {
    const distance = this.camera.position.distanceTo(p1);
    this.transition = {
      t: 0,
      duree: limiter(0.55 + distance * 0.22, 0.6, 1.5),
      p0: this.camera.position.clone(),
      q0: this.camera.quaternion.clone(),
      p1,
      q1,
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
    this.majHalo();
    this.majMarques();
    this.ecouteurs.mode(mode, mode === 'zoom' ? this.objetZoome : null);
  }

  /** Se rendre à un lieu. Renvoie faux si c'est impossible (trop sombre). */
  allerA(idLieu: string, puisZoomer: ObjetInteractif | null = null): boolean {
    const lieu = this.trouverLieu(idLieu);
    if (!lieu.accessibleDansLeNoir && !this.lumiereAllumee()) {
      this.ecouteurs.message('Il fait trop sombre pour aller par là.');
      return false;
    }
    if (this.transition) return false;
    if (lieu.id === this.lieu.id && this.mode === 'piece') {
      if (puisZoomer) this.zoomerSur(puisZoomer);
      return true;
    }
    const r = this.regardVers(lieu, puisZoomer ? puisZoomer.vue.cible : lieu.regard);
    const p1 = new THREE.Vector3();
    const q1 = new THREE.Quaternion();
    this.posePiece(lieu, r.lacet, r.tangage, p1, q1);
    this.objetZoome = null;
    this.zoomPiece = 1;
    this.zoomEnAttente = puisZoomer;
    this.changerMode('deplacement');
    this.lancerTransition(p1, q1, () => {
      this.lieu = lieu;
      this.lacet = this.lacetLisse = r.lacet;
      this.tangage = this.tangageLisse = r.tangage;
      this.changerMode('piece');
      this.ecouteurs.lieu(lieu.nom);
      const suite = this.zoomEnAttente;
      this.zoomEnAttente = null;
      if (suite) this.zoomerSur(suite);
    });
    return true;
  }

  /** Vue rapprochée d'un objet (double appui). */
  zoomerSur(objet: ObjetInteractif): boolean {
    if (this.transition) return false;
    if (objet.lieu !== this.lieu.id || this.mode !== 'piece') {
      return this.allerA(objet.lieu, objet);
    }
    const v = objet.vue;
    this.objetZoome = objet;
    this.azimut = this.azimutLisse = v.azimut;
    this.hauteur = this.hauteurLisse = v.hauteur;
    this.distance = this.distanceLisse = v.distance;
    const p1 = new THREE.Vector3();
    const q1 = new THREE.Quaternion();
    this.poseZoom(objet, v.azimut, v.hauteur, v.distance, p1, q1);
    this.changerMode('deplacement');
    this.lancerTransition(p1, q1, () => this.changerMode('zoom'));
    return true;
  }

  /** Quitter la vue rapprochée. */
  retour(): void {
    if (this.transition || this.mode !== 'zoom' || !this.objetZoome) return;
    const objet = this.objetZoome;
    const r = this.regardVers(this.lieu, objet.vue.cible);
    const p1 = new THREE.Vector3();
    const q1 = new THREE.Quaternion();
    this.posePiece(this.lieu, r.lacet, r.tangage, p1, q1);
    this.zoomPiece = 1;
    this.changerMode('deplacement');
    this.objetZoome = null;
    this.lancerTransition(p1, q1, () => {
      this.lacet = this.lacetLisse = r.lacet;
      this.tangage = this.tangageLisse = r.tangage;
      this.changerMode('piece');
    });
  }

  allumer(allume: boolean, immediat = false): void {
    this.lumiereCible = allume ? 1 : 0;
    if (immediat) {
      this.lumiere = this.lumiereCible;
      this.appliquerLumiere();
    }
    this.majMarques();
  }

  lumiereAllumee(): boolean {
    return this.lumiereCible > 0.5;
  }

  private appliquerLumiere(): void {
    this.niveau.reglerLumiere(this.lumiere);
    this.scene.environmentIntensity = THREE.MathUtils.lerp(0.12, 0.4, this.lumiere);
  }

  /** Remet le joueur au départ du niveau. */
  recommencer(): void {
    this.transition = null;
    this.objetZoome = null;
    this.zoomEnAttente = null;
    this.zoomPiece = 1;
    this.allumer(false, true);
    this.placerAuLieu(this.trouverLieu(this.niveau.lieuDeDepart));
    this.changerMode('piece');
  }

  // ---------- Gestes ----------

  private glisser(dx: number, dy: number): void {
    if (this.transition) return;
    if (this.mode === 'piece') {
      const k = (this.camera.fov * RAD) / Math.max(1, window.innerHeight);
      this.lacet += dx * k;
      this.tangage = limiter(this.tangage + dy * k, TANGAGE_MIN, TANGAGE_MAX);
    } else if (this.mode === 'zoom' && this.objetZoome) {
      const v = this.objetZoome.vue;
      const k = 220 / Math.max(320, Math.min(window.innerWidth, window.innerHeight));
      this.azimut -= dx * k * 0.5;
      if (v.azimutLibre < 180) this.azimut = limiter(this.azimut, v.azimut - v.azimutLibre, v.azimut + v.azimutLibre);
      this.hauteur = limiter(this.hauteur - dy * k * 0.4, v.hauteurMin, v.hauteurMax);
    }
  }

  private zoomer(facteur: number): void {
    if (this.transition) return;
    if (this.mode === 'piece') {
      this.zoomPiece = limiter(this.zoomPiece * facteur, 1, ZOOM_PIECE_MAX);
    } else if (this.mode === 'zoom' && this.objetZoome) {
      const v = this.objetZoome.vue;
      this.distance = limiter(this.distance / facteur, v.distanceMin, v.distanceMax);
    }
  }

  private viser(x: number, y: number): { objet?: ObjetInteractif; lieu?: string } {
    const ndc = new THREE.Vector2((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    this.rayon.setFromCamera(ndc, this.camera);
    const cibles: THREE.Object3D[] = [this.niveau.groupe, ...this.marques.values()];
    const touches = this.rayon.intersectObjects(cibles, true);
    for (const touche of touches) {
      let o: THREE.Object3D | null = touche.object;
      if (!estVisible(o)) continue;
      while (o) {
        if (o.userData.interactif) {
          const objet = this.niveau.objets.find((i) => i.id === o!.userData.interactif);
          if (objet) return { objet };
        }
        if (o.userData.lieu) return { lieu: o.userData.lieu as string };
        o = o.parent;
      }
      if (touche.object.name === 'sol') {
        // Appui sur le sol : le lieu le plus proche du point touché
        let meilleur: Lieu | null = null;
        let dMin = 1.1;
        for (const lieu of this.niveau.lieux) {
          const d = Math.hypot(lieu.position[0] - touche.point.x, lieu.position[1] - touche.point.z);
          if (d < dMin) {
            dMin = d;
            meilleur = lieu;
          }
        }
        return meilleur ? { lieu: meilleur.id } : {};
      }
      return {}; // un mur ou le plafond arrête le regard
    }
    return {};
  }

  private appui(x: number, y: number): void {
    if (this.mode !== 'piece' || this.transition) return;
    const vise = this.viser(x, y);
    if (vise.objet) {
      this.dernierObjetTouche = { objet: vise.objet, t: performance.now() };
      if (vise.objet.lieu !== this.lieu.id) {
        this.allerA(vise.objet.lieu);
      } else if (this.astucesRestantes > 0) {
        this.astucesRestantes--;
        this.ecouteurs.message('Double appui pour regarder de plus près.');
      }
    } else if (vise.lieu) {
      this.dernierObjetTouche = null;
      this.allerA(vise.lieu);
    }
  }

  private doubleAppui(x: number, y: number): void {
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
  }

  // ---------- Halo et marques au sol ----------

  private objetsAvecHalo(): ObjetInteractif[] {
    if (this.mode !== 'piece') return [];
    return this.niveau.objets.filter((o) => o.lieu === this.lieu.id);
  }

  private majHalo(): void {
    this.halo.selectedObjects = this.objetsAvecHalo().map((o) => o.objet);
    this.halo.enabled = this.halo.selectedObjects.length > 0;
  }

  private creerMarques(): void {
    for (const lieu of this.niveau.lieux) {
      const g = new THREE.Group();
      const anneau = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.2, 40), this.matMarque);
      anneau.rotation.x = -Math.PI / 2;
      const point = new THREE.Mesh(new THREE.CircleGeometry(0.04, 20), this.matMarque);
      point.rotation.x = -Math.PI / 2;
      const zone = new THREE.Mesh(new THREE.CircleGeometry(0.5, 20), new THREE.MeshBasicMaterial({ visible: false }));
      zone.rotation.x = -Math.PI / 2;
      zone.userData.zoneDeTouche = true;
      g.add(anneau, point, zone);
      g.position.set(lieu.position[0], 0.012, lieu.position[1]);
      g.userData.lieu = lieu.id;
      this.scene.add(g);
      this.marques.set(lieu.id, g);
    }
  }

  private majMarques(): void {
    for (const lieu of this.niveau.lieux) {
      const g = this.marques.get(lieu.id);
      if (!g) continue;
      const accessible = lieu.accessibleDansLeNoir || this.lumiereAllumee();
      g.visible = this.mode !== 'zoom' && lieu.id !== this.lieu?.id && accessible;
    }
  }

  // ---------- Pour l'interface et les tests ----------

  listeLieux(): Lieu[] {
    return this.niveau.lieux;
  }

  listeObjets(): ObjetInteractif[] {
    return this.niveau.objets;
  }

  etat() {
    return {
      mode: this.mode,
      enTransition: this.transition !== null,
      lieu: this.lieu.id,
      objetZoome: this.objetZoome?.id ?? null,
      lumiere: this.lumiereAllumee(),
      halos: this.objetsAvecHalo().map((o) => o.id),
      lacet: this.lacet,
      tangage: this.tangage,
      azimut: this.azimut,
      hauteur: this.hauteur,
      distance: this.distance,
      zoomPiece: this.zoomPiece,
      imagesParSeconde: this.imagesParSeconde,
      ratioPixels: this.ratioPixels,
    };
  }

  /** Position à l'écran d'un objet interactif ou de la marque d'un lieu. */
  aLEcran(id: string): { x: number; y: number; devant: boolean; derriere: boolean } | null {
    const objet = this.niveau.objets.find((o) => o.id === id);
    const marque = this.marques.get(id);
    const p = new THREE.Vector3();
    if (objet) p.copy(objet.vue.cible);
    else if (marque) p.copy(marque.position);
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
