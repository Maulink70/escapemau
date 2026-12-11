// Gestes au doigt et à la souris sur la scène : glisser, appui, double appui,
// pincement (deux doigts) et molette.

export interface EcouteursEntrees {
  /** Le doigt commence à glisser : x, y = l'endroit où il s'est posé. */
  debutGlisser(x: number, y: number): void;
  /** Glissement d'un doigt ou de la souris, en pixels depuis le dernier appel ; x, y = position actuelle. */
  glisser(dx: number, dy: number, x: number, y: number): void;
  /** Le doigt qui glissait se lève (ou un second doigt arrive). */
  finGlisser(): void;
  /** Appui simple (x, y en pixels dans la fenêtre). */
  appui(x: number, y: number): void;
  /** Second appui rapproché au même endroit. */
  doubleAppui(x: number, y: number): void;
  /** Zoom : facteur > 1 pour se rapprocher. */
  zoomer(facteur: number): void;
}

const SEUIL_GLISSEMENT = 7; // pixels avant de considérer que le doigt glisse
const DUREE_APPUI = 400; // ms au plus pour un appui
const DELAI_DOUBLE = 340; // ms au plus entre deux appuis
const ECART_DOUBLE = 34; // pixels au plus entre deux appuis

interface Doigt {
  x: number;
  y: number;
  departX: number;
  departY: number;
  debut: number;
  aGlisse: boolean;
}

export function brancherEntrees(surface: HTMLElement, ecouteurs: EcouteursEntrees): () => void {
  const doigts = new Map<number, Doigt>();
  let ecartPincement = 0;
  let dernierAppui = { x: 0, y: 0, t: -Infinity };
  let pincementEnCours = false;

  function ecart(): number {
    const [a, b] = [...doigts.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function enfonce(e: PointerEvent): void {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    surface.setPointerCapture?.(e.pointerId);
    doigts.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY,
      departX: e.clientX,
      departY: e.clientY,
      debut: performance.now(),
      aGlisse: false,
    });
    if (doigts.size === 2) {
      for (const d of doigts.values()) {
        if (d.aGlisse) {
          d.aGlisse = false;
          ecouteurs.finGlisser();
        }
      }
      ecartPincement = ecart();
      pincementEnCours = true;
    }
    e.preventDefault();
  }

  function bouge(e: PointerEvent): void {
    const d = doigts.get(e.pointerId);
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    d.x = e.clientX;
    d.y = e.clientY;
    if (doigts.size >= 2) {
      const nouveau = ecart();
      if (ecartPincement > 0 && nouveau > 0) ecouteurs.zoomer(nouveau / ecartPincement);
      ecartPincement = nouveau;
      return;
    }
    if (!d.aGlisse && Math.hypot(d.x - d.departX, d.y - d.departY) > SEUIL_GLISSEMENT) {
      if (pincementEnCours) return;
      d.aGlisse = true;
      surface.classList.add('glisse');
      ecouteurs.debutGlisser(d.departX, d.departY);
    }
    if (d.aGlisse && !pincementEnCours) ecouteurs.glisser(dx, dy, d.x, d.y);
  }

  function leve(e: PointerEvent): void {
    const d = doigts.get(e.pointerId);
    if (!d) return;
    doigts.delete(e.pointerId);
    surface.classList.remove('glisse');
    if (d.aGlisse) ecouteurs.finGlisser();
    if (doigts.size === 0) {
      const etaitPincement = pincementEnCours;
      pincementEnCours = false;
      if (etaitPincement) return;
    } else {
      return;
    }
    const maintenant = performance.now();
    if (d.aGlisse || maintenant - d.debut > DUREE_APPUI) return;
    const proche = Math.hypot(d.x - dernierAppui.x, d.y - dernierAppui.y) < ECART_DOUBLE;
    if (proche && maintenant - dernierAppui.t < DELAI_DOUBLE) {
      dernierAppui = { x: 0, y: 0, t: -Infinity };
      ecouteurs.doubleAppui(d.x, d.y);
    } else {
      dernierAppui = { x: d.x, y: d.y, t: maintenant };
      ecouteurs.appui(d.x, d.y);
    }
  }

  function annule(e: PointerEvent): void {
    if (doigts.get(e.pointerId)?.aGlisse) ecouteurs.finGlisser();
    doigts.delete(e.pointerId);
    if (doigts.size === 0) pincementEnCours = false;
    surface.classList.remove('glisse');
  }

  function molette(e: WheelEvent): void {
    e.preventDefault();
    ecouteurs.zoomer(Math.exp(-e.deltaY * 0.0012));
  }

  const sansMenu = (e: Event) => e.preventDefault();

  surface.addEventListener('pointerdown', enfonce);
  surface.addEventListener('pointermove', bouge);
  surface.addEventListener('pointerup', leve);
  surface.addEventListener('pointercancel', annule);
  surface.addEventListener('wheel', molette, { passive: false });
  surface.addEventListener('contextmenu', sansMenu);

  return () => {
    surface.removeEventListener('pointerdown', enfonce);
    surface.removeEventListener('pointermove', bouge);
    surface.removeEventListener('pointerup', leve);
    surface.removeEventListener('pointercancel', annule);
    surface.removeEventListener('wheel', molette);
    surface.removeEventListener('contextmenu', sansMenu);
  };
}
