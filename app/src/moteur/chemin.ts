// Marche libre dans la pièce : où le joueur peut se tenir, et par où il passe
// pour contourner les meubles. Tout se calcule vu de dessus, en (x, z).

/** Rectangle vu de dessus. */
export interface Rectangle {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Un point au sol : [x, z]. */
export type Point = [number, number];

const grossir = (r: Rectangle, m: number): Rectangle => ({ minX: r.minX - m, maxX: r.maxX + m, minZ: r.minZ - m, maxZ: r.maxZ + m });

const dedans = (p: Point, r: Rectangle): boolean => p[0] > r.minX && p[0] < r.maxX && p[1] > r.minZ && p[1] < r.maxZ;

const distance = (a: Point, b: Point): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

/**
 * Le point le plus proche où le joueur peut se tenir : dans la pièce, à un
 * `rayon` des murs et des meubles.
 */
export function contraindre(p: Point, sol: Rectangle, obstacles: Rectangle[], rayon: number): Point {
  const libre = grossir(sol, -rayon);
  const borner = (q: Point): Point => [Math.min(libre.maxX, Math.max(libre.minX, q[0])), Math.min(libre.maxZ, Math.max(libre.minZ, q[1]))];
  const gros = obstacles.map((o) => grossir(o, rayon));
  let q = borner(p);
  for (let tour = 0; tour < 4; tour++) {
    const gene = gros.find((o) => dedans(q, o));
    if (!gene) break;
    // On sort du meuble par le bord le plus proche qui reste dans la pièce.
    const sorties: Point[] = [
      [gene.minX, q[1]],
      [gene.maxX, q[1]],
      [q[0], gene.minZ],
      [q[0], gene.maxZ],
    ];
    const possibles = sorties.filter((s) => s[0] >= libre.minX && s[0] <= libre.maxX && s[1] >= libre.minZ && s[1] <= libre.maxZ);
    if (possibles.length === 0) break;
    const depuis = q;
    q = possibles.reduce((a, b) => (distance(depuis, a) <= distance(depuis, b) ? a : b));
  }
  return q;
}

/** Vrai si le segment a → b traverse l'intérieur du rectangle. */
function traverse(a: Point, b: Point, r: Rectangle): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const bords: [number, number][] = [
    [-dx, a[0] - r.minX],
    [dx, r.maxX - a[0]],
    [-dz, a[1] - r.minZ],
    [dz, r.maxZ - a[1]],
  ];
  for (const [p, q] of bords) {
    if (Math.abs(p) < 1e-9) {
      if (q <= 0) return false;
      continue;
    }
    const t = q / p;
    if (p < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 >= t1) return false;
  }
  return t1 - t0 > 1e-6;
}

/**
 * Trajet du joueur de `a` à `b` : la ligne droite si rien ne gêne, sinon le
 * plus court passage par les coins des meubles. Renvoie les points du trajet,
 * `a` et `b` compris.
 */
export function chemin(a: Point, b: Point, sol: Rectangle, obstacles: Rectangle[], rayon: number): Point[] {
  const murs = obstacles.map((o) => grossir(o, rayon - 0.01));
  // Un point de départ ou d'arrivée collé à un meuble ne doit pas tout bloquer.
  const bloque = (p: Point, q: Point): boolean => murs.some((m) => !dedans(a, m) && !dedans(b, m) && traverse(p, q, m));
  if (!bloque(a, b)) return [a, b];

  const libre = grossir(sol, -(rayon - 0.01));
  const coins: Point[] = [];
  for (const o of obstacles) {
    const g = grossir(o, rayon + 0.02);
    for (const c of [
      [g.minX, g.minZ],
      [g.maxX, g.minZ],
      [g.minX, g.maxZ],
      [g.maxX, g.maxZ],
    ] as Point[]) {
      const dansLaPiece = c[0] >= libre.minX && c[0] <= libre.maxX && c[1] >= libre.minZ && c[1] <= libre.maxZ;
      if (dansLaPiece && !murs.some((m) => dedans(c, m))) coins.push(c);
    }
  }

  // Plus court chemin (Dijkstra) entre a, les coins et b : une vingtaine de points au plus.
  const points: Point[] = [a, ...coins, b];
  const fin = points.length - 1;
  const cout = points.map(() => Infinity);
  const avant = points.map(() => -1);
  const vus = points.map(() => false);
  cout[0] = 0;
  for (;;) {
    let i = -1;
    for (let k = 0; k < points.length; k++) if (!vus[k] && (i < 0 || cout[k] < cout[i])) i = k;
    if (i < 0 || cout[i] === Infinity || i === fin) break;
    vus[i] = true;
    for (let k = 0; k < points.length; k++) {
      if (vus[k] || bloque(points[i], points[k])) continue;
      const c = cout[i] + distance(points[i], points[k]);
      if (c < cout[k]) {
        cout[k] = c;
        avant[k] = i;
      }
    }
  }
  if (cout[fin] === Infinity) return [a, b];
  const trajet: Point[] = [];
  for (let i = fin; i >= 0; i = avant[i]) trajet.unshift(points[i]);
  return trajet;
}
