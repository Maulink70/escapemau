// Apprentissage des gestes : pendant les premières minutes, une petite
// animation montre chaque geste au moment où il sert (regarder, marcher,
// regarder de près, tourner autour, ressortir). Elle s'efface dès que le
// joueur a fait le geste, et ne revient plus pour lui.
import type { Geste, Mode } from '../moteur/jeu';

interface Lecon {
  id: Geste;
  doigt: string;
  souris: string;
  /** Nombre de demi-secondes à attendre, la situation étant bonne, avant de montrer la leçon. */
  attente: number;
}

const LECONS: Lecon[] = [
  {
    id: 'regarder',
    doigt: 'Fais glisser ton doigt pour regarder autour de toi.',
    souris: 'Clique et fais glisser pour regarder autour de toi.',
    attente: 3,
  },
  {
    id: 'marcher',
    doigt: 'Touche le sol ou un meuble pour y aller.',
    souris: 'Clique sur le sol ou sur un meuble pour y aller.',
    attente: 3,
  },
  {
    id: 'zoomer',
    doigt: 'Approche-toi d\'un objet, puis double appui dessus pour le regarder de près.',
    souris: 'Approche-toi d\'un objet, puis double clic dessus pour le regarder de près.',
    attente: 2,
  },
  {
    id: 'approcher',
    doigt: 'Glisse pour tourner autour, écarte deux doigts pour t\'approcher.',
    souris: 'Clique et glisse pour tourner autour, molette pour t\'approcher.',
    attente: 3,
  },
  {
    id: 'retour',
    doigt: 'Pour ressortir : le bouton Retour, ou resserre deux doigts.',
    souris: 'Pour ressortir : le bouton Retour, ou la touche Échap.',
    attente: 9,
  },
];

/** Une leçon restée affichée tout ce temps sans être suivie n'insiste pas (en demi-secondes). */
const PATIENCE = 28;

export interface Situation {
  mode: Mode;
  /** Nombre d'objets à portée de main. */
  proches: number;
  /** Faux quand autre chose occupe l'écran (objet tenu, panneau ouvert, pause). */
  libre: boolean;
}

export class Gestes {
  private zone: HTMLElement;
  private dessin: HTMLElement;
  private texte: HTMLElement;
  private appris = new Set<Geste>();
  private montree: Lecon | null = null;
  private depuis = 0;
  private attente = 0;
  private actif = false;
  private tactile = window.matchMedia('(pointer: coarse)').matches;
  private minuterie = 0;
  private surAppris: (geste: Geste) => void;

  constructor(zone: HTMLElement, surAppris: (geste: Geste) => void) {
    this.zone = zone;
    this.dessin = zone.querySelector('.geste-dessin') as HTMLElement;
    this.texte = zone.querySelector('p') as HTMLElement;
    this.surAppris = surAppris;
    // Le dernier outil utilisé (doigt ou souris) décide de la phrase et du dessin.
    window.addEventListener(
      'pointerdown',
      (e) => {
        this.tactile = e.pointerType !== 'mouse';
      },
      true,
    );
  }

  /** Début d'une partie : on reprend là où en est ce joueur. */
  demarrer(appris: Geste[]): void {
    this.appris = new Set(appris);
    this.actif = true;
    this.attente = 0;
    this.cacher();
  }

  arreter(): void {
    this.actif = false;
    this.cacher();
  }

  /** Le joueur vient de faire ce geste : il le connaît. */
  fait(geste: Geste): void {
    if (!this.actif || this.appris.has(geste)) return;
    this.retenir(geste);
    if (this.montree?.id === geste) {
      // Un petit « bravo » avant de s'effacer.
      this.zone.classList.add('fait');
      window.clearTimeout(this.minuterie);
      this.minuterie = window.setTimeout(() => this.cacher(), 700);
      this.montree = null;
    }
  }

  /** Appelé deux fois par seconde pendant la partie. */
  tic(s: Situation): void {
    if (!this.actif) return;
    if (this.montree) {
      this.depuis++;
      if (!s.libre || !this.convient(this.montree, s)) {
        this.cacher();
      } else if (this.depuis > PATIENCE) {
        this.retenir(this.montree.id);
        this.cacher();
      }
      return;
    }
    if (this.zone.classList.contains('fait')) return;
    const suivante = LECONS.find((l) => !this.appris.has(l.id));
    if (!suivante || !s.libre || !this.convient(suivante, s)) {
      this.attente = 0;
      return;
    }
    this.attente++;
    if (this.attente >= suivante.attente) this.montrer(suivante);
  }

  /** La leçon affichée (pour les tests). */
  courante(): Geste | null {
    return this.montree?.id ?? null;
  }

  private convient(lecon: Lecon, s: Situation): boolean {
    if (lecon.id === 'zoomer') return s.mode === 'piece' && s.proches > 0;
    if (lecon.id === 'approcher' || lecon.id === 'retour') return s.mode === 'zoom';
    return s.mode === 'piece';
  }

  private retenir(geste: Geste): void {
    this.appris.add(geste);
    this.attente = 0;
    this.surAppris(geste);
  }

  private montrer(lecon: Lecon): void {
    this.montree = lecon;
    this.depuis = 0;
    this.attente = 0;
    this.texte.textContent = this.tactile ? lecon.doigt : lecon.souris;
    this.dessin.dataset.geste = lecon.id;
    this.dessin.dataset.outil = this.tactile ? 'doigt' : 'souris';
    this.zone.dataset.geste = lecon.id;
    this.zone.classList.remove('fait');
    this.zone.hidden = false;
  }

  private cacher(): void {
    window.clearTimeout(this.minuterie);
    this.montree = null;
    this.zone.hidden = true;
    this.zone.classList.remove('fait');
    delete this.zone.dataset.geste;
  }
}
