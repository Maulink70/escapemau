// Objet tenu devant les yeux : il quitte sa place, flotte face au joueur et se
// laisse tourner dans tous les sens. Sert quand on prend un objet du décor et
// quand on regarde un objet du sac. Dessiné par-dessus la pièce, dans sa propre
// petite scène éclairée, pour rester lisible même dans la pénombre.
import * as THREE from 'three';
import { Pass } from 'three/examples/jsm/postprocessing/Pass.js';

const RAD = Math.PI / 180;
const FOV = 40;
const DISTANCE = 0.6;
const RAYON = 0.13; // taille apparente de l'objet tenu devant les yeux
const REDUCTION_PORTE = 0.42; // plus petit quand on l'emporte sous le doigt
const VOILE = 0.62;
const INCLINAISON = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.35, -0.55, 0.08));

interface Origine {
  parent: THREE.Object3D;
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  echelle: THREE.Vector3;
  centreMonde: THREE.Vector3;
}

interface Tenue {
  objet: THREE.Object3D;
  rayon: number;
  /** Présente si l'objet vient du décor et peut y retourner. */
  origine: Origine | null;
}

interface Animation {
  t: number;
  duree: number;
  p0: THREE.Vector3;
  p1: THREE.Vector3;
  e0: number;
  e1: number;
  q0: THREE.Quaternion;
  q1: THREE.Quaternion | null;
  fin: (() => void) | null;
}

function adoucir(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

/** Boule englobante d'un objet (repère du monde), sans compter les zones de touche invisibles. */
export function bornes(objet: THREE.Object3D): { centre: THREE.Vector3; rayon: number } {
  objet.updateWorldMatrix(true, true);
  const boite = new THREE.Box3();
  objet.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.userData.zoneDeTouche) return;
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    boite.union(new THREE.Box3().copy(m.geometry.boundingBox!).applyMatrix4(m.matrixWorld));
  });
  if (boite.isEmpty()) return { centre: objet.getWorldPosition(new THREE.Vector3()), rayon: 0.1 };
  const boule = boite.getBoundingSphere(new THREE.Sphere());
  return { centre: boule.center, rayon: Math.max(0.01, boule.radius) };
}

/** Libère la mémoire des formes d'un objet qu'on ne reverra plus. */
export function liberer(objet: THREE.Object3D): void {
  objet.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) m.geometry.dispose();
  });
}

function eclairer(scene: THREE.Scene, force: number): void {
  const ciel = new THREE.HemisphereLight(0xfff1dc, 0x3a2f24, 1.3 * force);
  const cle = new THREE.DirectionalLight(0xffe2b8, 2.4 * force);
  cle.position.set(0.7, 1, 0.9);
  const contre = new THREE.DirectionalLight(0x9fb4d8, 0.8 * force);
  contre.position.set(-1, 0.3, 0.4);
  scene.add(ciel, cle, contre);
}

export class Examen {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.02, 30);
  private pivot = new THREE.Group();
  private voile: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private tenue: Tenue | null = null;
  private anim: Animation | null = null;
  private zoom = 1;
  private voileCible = 0;
  /** Présent quand on emporte l'objet : l'endroit de l'écran (-1 à 1) où se trouve le doigt. */
  private porte: THREE.Vector2 | null = null;
  private rayon = new THREE.Raycaster();

  constructor() {
    eclairer(this.scene, 1);
    this.voile = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 60),
      new THREE.MeshBasicMaterial({ color: 0x050403, transparent: true, opacity: 0, depthWrite: false }),
    );
    this.voile.position.z = -9;
    this.scene.add(this.voile, this.pivot);
  }

  /** Reflets : la même ambiance que la pièce. */
  reflets(texture: THREE.Texture): void {
    this.scene.environment = texture;
    this.scene.environmentIntensity = 0.55;
  }

  redimensionner(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  get visible(): boolean {
    return this.tenue !== null || this.voile.material.opacity > 0.01;
  }

  /** Vrai quand un objet est tenu (même en cours d'animation). */
  get tient(): boolean {
    return this.tenue !== null;
  }

  /** Vrai pendant une animation d'arrivée ou de départ. */
  get occupe(): boolean {
    return this.anim !== null;
  }

  /** Vrai pendant qu'on emporte l'objet sous le doigt. */
  get emporte(): boolean {
    return this.porte !== null;
  }

  private positionCible(): THREE.Vector3 {
    if (!this.porte) return new THREE.Vector3(0, 0, -DISTANCE);
    const demi = Math.tan((FOV * RAD) / 2) * DISTANCE;
    return new THREE.Vector3(this.porte.x * demi * this.camera.aspect, this.porte.y * demi, -DISTANCE);
  }

  private echelleCible(): number {
    if (!this.tenue) return 1;
    // Écran étroit (tablette à la verticale) : l'objet ne doit pas dépasser.
    const place = Math.min(1, this.camera.aspect * 0.95);
    const base = (RAYON * place) / this.tenue.rayon;
    return this.porte ? base * REDUCTION_PORTE : base * this.zoom;
  }

  /**
   * Vrai si ce point de l'écran (-1 à 1) touche l'objet tenu, à `marge` près
   * (en hauteurs d'écran) : c'est qu'on veut l'attraper.
   */
  surObjet(x: number, y: number, marge: number): boolean {
    if (!this.tenue) return false;
    this.scene.updateMatrixWorld();
    const mx = marge / Math.max(0.1, this.camera.aspect);
    // Le milieu de l'objet compte toujours, même s'il est creux (le trou d'une roue, l'anneau d'une clé).
    const demi = Math.tan((FOV * RAD) / 2) * DISTANCE;
    const coeur = (0.35 * this.tenue.rayon * this.pivot.scale.x) / demi;
    const ex = (x - this.pivot.position.x / (demi * this.camera.aspect)) * this.camera.aspect;
    const ey = y - this.pivot.position.y / demi;
    if (Math.hypot(ex, ey) < coeur) return true;
    const points: Array<[number, number]> = [
      [0, 0],
      [mx, 0],
      [-mx, 0],
      [0, marge],
      [0, -marge],
    ];
    for (const [dx, dy] of points) {
      this.rayon.setFromCamera(new THREE.Vector2(x + dx, y + dy), this.camera);
      if (this.rayon.intersectObject(this.pivot, true).length > 0) return true;
    }
    return false;
  }

  /** L'objet tenu ne retournera plus à sa place dans le décor : il appartient désormais au joueur. */
  adopter(): void {
    if (this.tenue) this.tenue.origine = null;
  }

  /** On emporte l'objet : il rapetisse, le voile s'efface, et il suit le doigt (x, y de -1 à 1). */
  porter(x: number, y: number): void {
    if (!this.tenue) return;
    if (!this.porte) this.porte = new THREE.Vector2();
    this.porte.set(x, y);
    this.anim = null;
    this.voileCible = 0;
  }

  /** Prend un objet du décor : il monte de sa place jusque devant les yeux. */
  prendre(objet: THREE.Object3D, cameraPiece: THREE.PerspectiveCamera): void {
    this.vider();
    const { centre, rayon } = bornes(objet);
    const origine: Origine = {
      parent: objet.parent!,
      position: objet.position.clone(),
      quaternion: objet.quaternion.clone(),
      echelle: objet.scale.clone(),
      centreMonde: centre.clone(),
    };
    cameraPiece.updateMatrixWorld();
    const inverse = cameraPiece.matrixWorldInverse;
    const k = this.rapport(cameraPiece);
    const c = centre.clone().applyMatrix4(inverse);
    // L'objet garde exactement la place qu'il avait à l'écran au départ.
    const local = new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z).multiply(new THREE.Matrix4().multiplyMatrices(inverse, objet.matrixWorld));
    this.pivot.position.set(c.x * k, c.y * k, c.z);
    this.pivot.quaternion.identity();
    this.pivot.scale.setScalar(k);
    this.pivot.add(objet);
    local.decompose(objet.position, objet.quaternion, objet.scale);
    this.tenue = { objet, rayon, origine };
    this.zoom = 1;
    this.voileCible = VOILE;
    this.anim = {
      t: 0,
      duree: 0.5,
      p0: this.pivot.position.clone(),
      p1: this.positionCible(),
      e0: k,
      e1: this.echelleCible(),
      q0: this.pivot.quaternion.clone(),
      q1: null,
      fin: null,
    };
  }

  /** Montre un objet du sac (il apparaît directement devant les yeux). */
  montrer(objet: THREE.Object3D, avecEclat = false): void {
    this.vider();
    const { centre, rayon } = bornes(objet);
    objet.position.sub(centre);
    this.pivot.add(objet);
    this.pivot.quaternion.copy(INCLINAISON);
    this.tenue = { objet, rayon, origine: null };
    this.zoom = 1;
    this.voileCible = VOILE;
    const p = this.positionCible();
    const e = this.echelleCible();
    this.pivot.position.copy(p);
    this.pivot.scale.setScalar(e * (avecEclat ? 0.25 : 0.7));
    this.anim = {
      t: 0,
      duree: avecEclat ? 0.55 : 0.22,
      p0: p.clone(),
      p1: p,
      e0: this.pivot.scale.x,
      e1: e,
      q0: this.pivot.quaternion.clone(),
      q1: null,
      fin: null,
    };
    if (avecEclat) {
      // Un tour sur lui-même pour présenter le nouvel objet.
      this.anim.q0 = INCLINAISON.clone().premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI));
      this.anim.q1 = INCLINAISON.clone();
    }
  }

  /** L'objet retourne à sa place dans le décor. */
  reposer(cameraPiece: THREE.PerspectiveCamera, fin: () => void): void {
    const tenue = this.tenue;
    if (!tenue || !tenue.origine || this.anim) return;
    const origine = tenue.origine;
    cameraPiece.updateMatrixWorld();
    const k = this.rapport(cameraPiece);
    const c = origine.centreMonde.clone().applyMatrix4(cameraPiece.matrixWorldInverse);
    this.voileCible = 0;
    this.anim = {
      t: 0,
      duree: 0.45,
      p0: this.pivot.position.clone(),
      p1: new THREE.Vector3(c.x * k, c.y * k, c.z),
      e0: this.pivot.scale.x,
      e1: k,
      q0: this.pivot.quaternion.clone(),
      q1: new THREE.Quaternion(),
      fin: () => {
        origine.parent.add(tenue.objet);
        tenue.objet.position.copy(origine.position);
        tenue.objet.quaternion.copy(origine.quaternion);
        tenue.objet.scale.copy(origine.echelle);
        this.tenue = null;
        fin();
      },
    };
  }

  /** L'objet file vers un coin de l'écran (l'icône du sac) en rapetissant, puis disparaît. */
  escamoter(x: number, y: number, fin: () => void): void {
    const tenue = this.tenue;
    if (!tenue || this.anim) return;
    const demi = Math.tan((FOV * RAD) / 2) * DISTANCE;
    this.voileCible = 0;
    this.anim = {
      t: 0,
      duree: 0.42,
      p0: this.pivot.position.clone(),
      p1: new THREE.Vector3(x * demi * this.camera.aspect, y * demi, -DISTANCE),
      e0: this.pivot.scale.x,
      e1: this.pivot.scale.x * 0.08,
      q0: this.pivot.quaternion.clone(),
      q1: null,
      fin: () => {
        this.pivot.remove(tenue.objet);
        liberer(tenue.objet);
        this.tenue = null;
        this.porte = null;
        fin();
      },
    };
  }

  /** Retire tout de suite l'objet montré (objet du sac). Garde ou non le voile sombre. */
  vider(garderVoile = false): void {
    if (this.tenue) {
      this.pivot.remove(this.tenue.objet);
      if (!this.tenue.origine) liberer(this.tenue.objet);
    }
    this.tenue = null;
    this.anim = null;
    this.porte = null;
    this.voileCible = garderVoile ? VOILE : 0;
  }

  voiler(actif: boolean): void {
    this.voileCible = actif ? VOILE : 0;
  }

  tourner(dx: number, dy: number): void {
    if (!this.tenue || this.anim || this.porte) return;
    const k = 0.0085;
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), dx * k);
    q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), dy * k));
    this.pivot.quaternion.premultiply(q);
  }

  zoomer(facteur: number): void {
    if (!this.tenue) return;
    this.zoom = Math.min(2, Math.max(0.6, this.zoom * facteur));
  }

  avancer(dt: number): void {
    const o = this.voile.material.opacity;
    this.voile.material.opacity = o + (this.voileCible - o) * (1 - Math.exp(-dt * 9));
    if (this.anim) {
      const a = this.anim;
      a.t = Math.min(1, a.t + dt / a.duree);
      const k = adoucir(a.t);
      this.pivot.position.lerpVectors(a.p0, a.p1, k);
      this.pivot.scale.setScalar(a.e0 + (a.e1 - a.e0) * k);
      if (a.q1) this.pivot.quaternion.slerpQuaternions(a.q0, a.q1, k);
      if (a.t >= 1) {
        this.anim = null;
        a.fin?.();
      }
    } else if (this.tenue) {
      // Suit le pincement, les changements de taille d'écran et, quand on l'emporte, le doigt.
      const k = 1 - Math.exp(-dt * (this.porte ? 30 : 12));
      this.pivot.position.lerp(this.positionCible(), k);
      const e = this.pivot.scale.x + (this.echelleCible() - this.pivot.scale.x) * k;
      this.pivot.scale.setScalar(e);
    }
  }

  /** Passage de la taille vue par la caméra de la pièce à celle vue par la caméra d'examen. */
  private rapport(cameraPiece: THREE.PerspectiveCamera): number {
    return Math.tan((FOV * RAD) / 2) / Math.tan((cameraPiece.fov * RAD) / 2);
  }

  /** Petite image d'un objet, pour les cases du sac. */
  vignette(renderer: THREE.WebGLRenderer, objet: THREE.Object3D): string {
    const taille = 176;
    const scene = new THREE.Scene();
    eclairer(scene, 0.62);
    scene.environment = this.scene.environment;
    scene.environmentIntensity = 0.45;
    const { centre, rayon } = bornes(objet);
    objet.position.sub(centre);
    const pivot = new THREE.Group();
    pivot.add(objet);
    pivot.quaternion.copy(INCLINAISON);
    pivot.scale.setScalar(1 / rayon);
    scene.add(pivot);
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
    camera.position.z = 4.1;

    const cible = new THREE.WebGLRenderTarget(taille, taille, { samples: 4 });
    const avant = renderer.getRenderTarget();
    const couleur = renderer.getClearColor(new THREE.Color());
    const alpha = renderer.getClearAlpha();
    renderer.setRenderTarget(cible);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(scene, camera);
    const pixels = new Uint8Array(taille * taille * 4);
    renderer.readRenderTargetPixels(cible, 0, 0, taille, taille, pixels);
    renderer.setRenderTarget(avant);
    renderer.setClearColor(couleur, alpha);
    cible.dispose();
    liberer(objet);

    // L'image sort en lumière « linéaire » et à l'envers : on la remet d'aplomb.
    const toile = document.createElement('canvas');
    toile.width = toile.height = taille;
    const ctx = toile.getContext('2d')!;
    const image = ctx.createImageData(taille, taille);
    const gamma = new Uint8Array(256);
    for (let i = 0; i < 256; i++) gamma[i] = Math.round(255 * Math.pow(i / 255, 1 / 2.2));
    for (let y = 0; y < taille; y++) {
      for (let x = 0; x < taille; x++) {
        const s = ((taille - 1 - y) * taille + x) * 4;
        const d = (y * taille + x) * 4;
        image.data[d] = gamma[pixels[s]];
        image.data[d + 1] = gamma[pixels[s + 1]];
        image.data[d + 2] = gamma[pixels[s + 2]];
        image.data[d + 3] = pixels[s + 3];
      }
    }
    ctx.putImageData(image, 0, 0);
    return toile.toDataURL('image/png');
  }
}

/** Dessine l'objet tenu par-dessus la pièce déjà rendue. */
export class PasseExamen extends Pass {
  constructor(private examen: Examen) {
    super();
    this.needsSwap = false;
  }

  override render(renderer: THREE.WebGLRenderer, _ecriture: THREE.WebGLRenderTarget, lecture: THREE.WebGLRenderTarget): void {
    if (!this.examen.visible) return;
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(this.renderToScreen ? null : lecture);
    renderer.clearDepth();
    renderer.render(this.examen.scene, this.examen.camera);
    renderer.autoClear = auto;
  }
}
