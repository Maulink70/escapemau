// Les sons du jeu, fabriqués sur place par le navigateur (Web Audio) : souffle
// filtré et petites notes pour les bruitages, et une musique de fond lente et
// sombre écrite note par note. Aucun fichier à charger, donc rien à télécharger
// et tout marche hors ligne. Le son ne démarre qu'au premier geste du joueur
// (règle des navigateurs).

export type NomSon =
  | 'cran'
  | 'declic'
  | 'clac'
  | 'tiroir'
  | 'prise'
  | 'range'
  | 'pose'
  | 'assemble'
  | 'refus'
  | 'cliquet'
  | 'grincement'
  | 'serrure'
  | 'porte'
  | 'lampe'
  | 'note'
  | 'reussite'
  | 'succes'
  | 'indice'
  | 'pas';

type Fabrique = (s: Sons, t: number) => void;

const VOLUME = 1.4;

// ---------- La musique de fond ----------
// Ré mineur, très lent : une nappe grave qui change d'accord toutes les huit secondes,
// quelques notes de boîte à musique qui résonnent, et par moments un filet aigu qui tremble.

/** Durée d'un accord, en secondes. */
const MESURE = 8;

interface Accord {
  basse: number;
  nappe: [number, number, number];
  chant: number[];
}

const RE: Accord = { basse: 73.42, nappe: [146.83, 174.61, 220], chant: [293.66, 349.23, 440, 587.33, 698.46] };
const SI_BEMOL: Accord = { basse: 116.54, nappe: [146.83, 174.61, 233.08], chant: [293.66, 349.23, 466.16, 587.33] };
const SOL: Accord = { basse: 98, nappe: [146.83, 196, 233.08], chant: [293.66, 392, 466.16, 587.33] };
const LA: Accord = { basse: 110, nappe: [164.81, 220, 277.18], chant: [329.63, 440, 554.37, 659.25] };
const MI_BEMOL: Accord = { basse: 77.78, nappe: [155.56, 196, 233.08], chant: [311.13, 392, 466.16, 622.25] };
/** La suite d'accords, rejouée en boucle (un peu plus d'une minute). */
const SUITE: Accord[] = [RE, SI_BEMOL, SOL, LA, RE, MI_BEMOL, RE, LA];
/** Moments de la mesure (en secondes) où une note de boîte à musique peut tomber. */
const TEMPS_DU_CHANT = [1, 2.5, 4, 5.5, 7];

export class Sons {
  private ctx: AudioContext | null = null;
  private maitre: GainNode | null = null;
  private voixAmbiance: GainNode | null = null;
  private ambianceMontee = false;
  private tampon: AudioBuffer | null = null;
  private actif = true;
  private ambianceVoulue = false;
  /** Entrée de l'écho de la musique. */
  private echo: GainNode | null = null;
  /** Jusqu'où (sur l'horloge du son) la musique est déjà écrite, et à quelle mesure on en est. */
  private musiqueEcrite = 0;
  private mesure = 0;
  private derniereNote = 440;
  /** Les derniers sons demandés (pour le menu de test et les tests automatiques). */
  readonly journal: NomSon[] = [];

  constructor() {
    const reveil = (): void => this.reveiller();
    window.addEventListener('pointerdown', reveil, true);
    window.addEventListener('keydown', reveil, true);
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) void this.ctx.suspend().catch(() => undefined);
      else if (this.actif) void this.ctx.resume().catch(() => undefined);
    });
    // La musique s'écrit quelques secondes à l'avance, tant que l'ambiance joue.
    window.setInterval(() => this.composer(), 1000);
  }

  estActif(): boolean {
    return this.actif;
  }

  /** Vrai quand le navigateur laisse réellement sortir du son. */
  enMarche(): boolean {
    return this.ctx?.state === 'running';
  }

  /** Coupe ou remet tout le son du jeu. */
  activer(oui: boolean): void {
    this.actif = oui;
    if (oui) this.reveiller();
    if (this.ctx && this.maitre) this.maitre.gain.setTargetAtTime(oui ? VOLUME : 0, this.ctx.currentTime, 0.03);
  }

  /** À appeler sur un geste du joueur : crée la sortie son, ou la relance. */
  reveiller(): void {
    if (!this.actif) return;
    try {
      if (!this.ctx) {
        const Classe =
          window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Classe) return;
        this.ctx = new Classe();
        const limiteur = this.ctx.createDynamicsCompressor();
        // Garde-fou : plusieurs bruits en même temps ne saturent pas la sortie.
        limiteur.threshold.value = -9;
        limiteur.knee.value = 6;
        limiteur.ratio.value = 10;
        limiteur.attack.value = 0.002;
        limiteur.release.value = 0.12;
        this.maitre = this.ctx.createGain();
        this.maitre.gain.value = VOLUME;
        this.maitre.connect(limiteur).connect(this.ctx.destination);
        // Deux secondes de souffle, rejouées en boucle par tous les bruits.
        const n = this.ctx.sampleRate * 2;
        this.tampon = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
        const d = this.tampon.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state === 'suspended' && !document.hidden) void this.ctx.resume().catch(() => undefined);
      this.reglerAmbiance();
    } catch {
      // Pas de son sur cet appareil : le jeu continue en silence.
      this.ctx = null;
    }
  }

  /** Joue un son (dans `delai` secondes). Sans effet si le son est coupé. */
  jouer(nom: NomSon, delai = 0): void {
    this.journal.push(nom);
    if (this.journal.length > 40) this.journal.shift();
    if (!this.actif || !this.ctx || this.ctx.state !== 'running') return;
    try {
      FABRIQUES[nom](this, this.ctx.currentTime + delai + 0.004);
    } catch {
      // Un son raté ne doit jamais gêner le jeu.
    }
  }

  /** Le fond d'ambiance : il ne joue que pendant la partie. */
  ambiance(marche: boolean): void {
    this.ambianceVoulue = marche;
    this.reglerAmbiance();
  }

  ambianceEnCours(): boolean {
    return this.ambianceVoulue;
  }

  private reglerAmbiance(): void {
    const ctx = this.ctx;
    if (!ctx || !this.maitre) return;
    if (!this.ambianceMontee) {
      if (!this.ambianceVoulue) return;
      this.ambianceMontee = true;
      this.voixAmbiance = ctx.createGain();
      this.voixAmbiance.gain.value = 0;
      this.voixAmbiance.connect(this.maitre);
      // Un écho qui s'éteint doucement : les notes résonnent comme dans une grande pièce vide.
      this.echo = ctx.createGain();
      const retard = ctx.createDelay(1);
      retard.delayTime.value = 0.46;
      const sourdine = ctx.createBiquadFilter();
      sourdine.type = 'lowpass';
      sourdine.frequency.value = 1700;
      const retour = ctx.createGain();
      retour.gain.value = 0.42;
      this.echo.connect(retard).connect(sourdine).connect(retour).connect(retard);
      sourdine.connect(this.voixAmbiance);
    }
    this.voixAmbiance?.gain.setTargetAtTime(this.ambianceVoulue ? 1 : 0, ctx.currentTime, 0.5);
    this.composer();
  }

  /** Écrit la suite de la musique, quelques secondes à l'avance. */
  private composer(): void {
    const ctx = this.ctx;
    if (!this.ambianceVoulue || !this.actif || !ctx || ctx.state !== 'running' || !this.voixAmbiance) return;
    // Après une pause, on repart de maintenant (les notes déjà écrites se sont tues pendant ce temps).
    if (this.musiqueEcrite < ctx.currentTime) this.musiqueEcrite = ctx.currentTime + 0.15;
    while (this.musiqueEcrite < ctx.currentTime + 3) {
      try {
        this.ecrireMesure(this.musiqueEcrite, this.mesure);
      } catch {
        // Une mesure ratée ne doit jamais gêner le jeu.
      }
      this.musiqueEcrite += MESURE;
      this.mesure++;
    }
  }

  /** Une mesure de musique à partir de l'instant `t` : la nappe, la basse, quelques notes, parfois un filet aigu. */
  private ecrireMesure(t: number, numero: number): void {
    const accord = SUITE[numero % SUITE.length];
    for (const f of accord.nappe) this.nappe(t, f, 0.012);
    this.nappe(t, accord.basse, 0.02, 'triangle', 420);
    this.nappe(t, accord.basse * 2, 0.009, 'triangle', 420);
    // Deux ou trois notes de boîte à musique, jamais aux mêmes moments ; de temps en temps, le silence.
    if (Math.random() > 0.14) {
      const combien = Math.random() < 0.5 ? 2 : 3;
      const moments = [...TEMPS_DU_CHANT].sort(() => Math.random() - 0.5).slice(0, combien).sort((a, b) => a - b);
      for (const moment of moments) {
        // De préférence une note voisine de la précédente : la mélodie avance à petits pas.
        const choix = [...accord.chant].sort((a, b) => Math.abs(a - this.derniereNote) - Math.abs(b - this.derniereNote));
        const f = choix[Math.random() < 0.6 ? 1 : Math.random() < 0.5 ? 0 : Math.min(2, choix.length - 1)];
        this.derniereNote = f;
        this.carillon(t + moment, f, 0.06);
      }
    }
    // Un filet aigu qui tremble, une mesure sur trois environ.
    if (numero % 3 === 2) this.filet(t + 1.5, accord.chant[accord.chant.length - 1] * 2, MESURE - 2.5, 0.009);
  }

  /** Une note tenue de la nappe : deux ondes un peu désaccordées, assourdies, qui montent et retombent lentement. */
  private nappe(t: number, f: number, volume: number, forme: OscillatorType = 'sawtooth', coupure = 900): void {
    const ctx = this.ctx;
    if (!ctx || !this.voixAmbiance) return;
    const filtre = ctx.createBiquadFilter();
    filtre.type = 'lowpass';
    filtre.Q.value = 0.6;
    filtre.frequency.setValueAtTime(coupure * 0.55, t);
    filtre.frequency.linearRampToValueAtTime(coupure, t + MESURE * 0.5);
    filtre.frequency.linearRampToValueAtTime(coupure * 0.55, t + MESURE + 3);
    const g = ctx.createGain();
    // Chaque accord monte pendant que le précédent retombe : on ne sent pas la couture.
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(volume, t + 3);
    g.gain.setValueAtTime(volume, t + MESURE);
    g.gain.linearRampToValueAtTime(0, t + MESURE + 3);
    filtre.connect(g).connect(this.voixAmbiance);
    for (const ecart of [1.003, 0.997]) {
      const o = ctx.createOscillator();
      o.type = forme;
      o.frequency.value = f * ecart;
      o.connect(filtre);
      o.start(t);
      o.stop(t + MESURE + 3.1);
    }
  }

  /** Une note de boîte à musique : claire, qui s'éteint lentement, reprise par l'écho. */
  private carillon(t: number, f: number, volume: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.voixAmbiance) return;
    const sortie = ctx.createGain();
    sortie.connect(this.voixAmbiance);
    if (this.echo) sortie.connect(this.echo);
    for (const [rang, part, duree] of [
      [1, 1, 3.6],
      [2, 0.3, 2.2],
      [3.01, 0.1, 0.9],
    ]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f * rang;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(volume * part, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
      o.connect(g).connect(sortie);
      o.start(t);
      o.stop(t + duree + 0.05);
    }
  }

  /** Un filet de son aigu, qui tremble un peu : il apparaît et disparaît sans attaque. */
  private filet(t: number, f: number, duree: number, volume: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.voixAmbiance) return;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = f;
    const tremblement = ctx.createOscillator();
    tremblement.frequency.value = 4.6;
    const ampleur = ctx.createGain();
    ampleur.gain.value = f * 0.004;
    tremblement.connect(ampleur).connect(o.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(volume, t + duree * 0.45);
    g.gain.linearRampToValueAtTime(0, t + duree);
    o.connect(g).connect(this.voixAmbiance);
    if (this.echo) g.connect(this.echo);
    o.start(t);
    tremblement.start(t);
    o.stop(t + duree + 0.05);
    tremblement.stop(t + duree + 0.05);
  }

  // ---------- Briques ----------

  /** Une note : forme d'onde, fréquence qui glisse de `f0` à `f1`, volume qui retombe. */
  ton(t: number, forme: OscillatorType, f0: number, f1: number, duree: number, volume: number, attaque = 0.004): void {
    const ctx = this.ctx;
    if (!ctx || !this.maitre) return;
    const o = ctx.createOscillator();
    o.type = forme;
    o.frequency.setValueAtTime(f0, t);
    if (f1 > 0 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + duree);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(volume, t + attaque);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
    o.connect(g).connect(this.maitre);
    o.start(t);
    o.stop(t + duree + 0.03);
  }

  /** Un souffle filtré : frottement, choc, froissement selon le filtre et la durée. */
  souffle(
    t: number,
    type: BiquadFilterType,
    f0: number,
    f1: number,
    q: number,
    duree: number,
    volume: number,
    vers: AudioNode | null = null,
    attaque = 0.003,
    tenu = false,
  ): void {
    const ctx = this.ctx;
    const sortie = vers ?? this.maitre;
    if (!ctx || !sortie || !this.tampon) return;
    const s = ctx.createBufferSource();
    s.buffer = this.tampon;
    s.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(f0, t);
    if (f1 > 0 && f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + duree);
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    if (tenu) {
      // Un frottement qui dure : il monte, tient, puis retombe.
      g.gain.linearRampToValueAtTime(volume, t + Math.min(attaque, duree * 0.4));
      g.gain.setValueAtTime(volume, t + duree * 0.7);
      g.gain.linearRampToValueAtTime(0.0001, t + duree);
    } else {
      g.gain.exponentialRampToValueAtTime(volume, t + Math.min(attaque, duree * 0.5));
      g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
    }
    s.connect(f).connect(g).connect(sortie);
    s.start(t, Math.random() * 1.5);
    s.stop(t + duree + 0.03);
  }

  /** Un grincement : une note rauque qui tremble, passée dans un filtre étroit. */
  grince(t: number, f0: number, f1: number, duree: number, volume: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.maitre) return;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.linearRampToValueAtTime(f1, t + duree);
    const tremblement = ctx.createOscillator();
    tremblement.frequency.value = 9;
    const ampleur = ctx.createGain();
    ampleur.gain.value = f0 * 0.09;
    tremblement.connect(ampleur).connect(o.frequency);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(700, t);
    f.frequency.linearRampToValueAtTime(1100, t + duree);
    f.Q.value = 4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(volume, t + duree * 0.25);
    g.gain.exponentialRampToValueAtTime(volume * 0.6, t + duree * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
    o.connect(f).connect(g).connect(this.maitre);
    o.start(t);
    tremblement.start(t);
    o.stop(t + duree + 0.03);
    tremblement.stop(t + duree + 0.03);
  }
}

/** Une petite cloche : la note et un harmonique, qui résonnent. */
function cloche(s: Sons, t: number, frequence: number, duree: number, volume: number): void {
  s.ton(t, 'sine', frequence, 0, duree, volume, 0.006);
  s.ton(t, 'sine', frequence * 2.01, 0, duree * 0.6, volume * 0.35, 0.006);
}

const FABRIQUES: Record<NomSon, Fabrique> = {
  // Un anneau du cadran passe un cran.
  cran: (s, t) => {
    s.souffle(t, 'bandpass', 2600, 0, 3, 0.03, 0.6);
    s.ton(t, 'triangle', 1500, 900, 0.035, 0.16);
  },
  // Petit choc d'une pièce qui arrive en butée.
  declic: (s, t) => {
    s.souffle(t, 'bandpass', 1300, 0, 2, 0.04, 0.38);
    s.ton(t, 'sine', 170, 90, 0.07, 0.3);
  },
  // Manette, loquet : un claquement franc, en deux temps.
  clac: (s, t) => {
    s.souffle(t, 'bandpass', 1500, 0, 1.5, 0.045, 0.6);
    s.ton(t, 'square', 150, 90, 0.06, 0.16);
    s.souffle(t + 0.07, 'bandpass', 900, 0, 1.5, 0.05, 0.4);
    s.ton(t + 0.07, 'sine', 110, 70, 0.09, 0.3);
  },
  // Le bois d'un tiroir qui glisse.
  tiroir: (s, t) => {
    s.souffle(t, 'bandpass', 380, 720, 1.2, 0.36, 0.6, null, 0.06, true);
    s.souffle(t, 'lowpass', 260, 0, 0.7, 0.36, 0.45, null, 0.06, true);
  },
  // On prend un objet.
  prise: (s, t) => {
    s.ton(t, 'sine', 520, 780, 0.1, 0.16, 0.01);
    s.souffle(t, 'highpass', 3000, 0, 0.7, 0.05, 0.1);
  },
  // L'objet tombe dans le sac.
  range: (s, t) => {
    s.souffle(t, 'lowpass', 900, 300, 0.7, 0.16, 0.4, null, 0.02);
    s.ton(t + 0.03, 'sine', 240, 150, 0.12, 0.2);
  },
  // Un objet posé à sa place, ou reposé.
  pose: (s, t) => {
    s.ton(t, 'sine', 190, 95, 0.13, 0.4);
    s.souffle(t, 'bandpass', 900, 0, 1.5, 0.04, 0.32);
  },
  // Deux pièces s'emboîtent : deux clics de métal, puis une note claire.
  assemble: (s, t) => {
    s.souffle(t, 'bandpass', 2200, 0, 3, 0.035, 0.45);
    s.souffle(t + 0.09, 'bandpass', 1700, 0, 3, 0.04, 0.5);
    cloche(s, t + 0.14, 1320, 0.7, 0.24);
  },
  // Ça ne va pas ici.
  refus: (s, t) => {
    s.ton(t, 'triangle', 200, 170, 0.09, 0.22);
    s.ton(t + 0.12, 'triangle', 165, 135, 0.13, 0.22);
  },
  // La manivelle : le cliquet du mécanisme.
  cliquet: (s, t) => {
    s.souffle(t, 'bandpass', 3200, 0, 4, 0.022, 0.55);
    s.ton(t, 'triangle', 700, 420, 0.03, 0.18);
  },
  // Une porte vitrée qui tourne sur ses gonds.
  grincement: (s, t) => {
    s.grince(t, 150, 230, 0.75, 0.75);
  },
  // La clé tourne dans la serrure.
  serrure: (s, t) => {
    s.souffle(t, 'bandpass', 2400, 0, 4, 0.03, 0.4);
    s.souffle(t + 0.16, 'bandpass', 1100, 0, 2, 0.06, 0.6);
    s.ton(t + 0.16, 'sine', 130, 75, 0.14, 0.4);
  },
  // La lourde porte du fond s'ouvre.
  porte: (s, t) => {
    s.grince(t, 95, 170, 1.7, 0.8);
    s.souffle(t, 'lowpass', 320, 0, 0.7, 1.7, 0.6, null, 0.3, true);
    s.ton(t + 1.7, 'sine', 85, 50, 0.3, 0.4);
  },
  // La lampe s'allume : un grésillement, puis elle tient.
  lampe: (s, t) => {
    s.souffle(t, 'highpass', 5000, 0, 0.7, 0.2, 0.16, null, 0.02, true);
    s.ton(t, 'sawtooth', 100, 100, 0.3, 0.07, 0.05);
    cloche(s, t + 0.1, 1760, 0.5, 0.09);
  },
  // Le crayon dans le carnet.
  note: (s, t) => {
    s.souffle(t, 'bandpass', 3600, 2400, 2, 0.09, 0.32, null, 0.02, true);
    s.souffle(t + 0.13, 'bandpass', 2800, 3800, 2, 0.11, 0.32, null, 0.02, true);
  },
  // Une étape de l'énigme est franchie.
  reussite: (s, t) => {
    cloche(s, t, 784, 0.5, 0.2);
    cloche(s, t + 0.14, 1175, 0.8, 0.2);
  },
  // Le niveau est terminé.
  succes: (s, t) => {
    [523, 659, 784, 1047].forEach((f, i) => cloche(s, t + i * 0.15, f, i === 3 ? 1.4 : 0.6, 0.19));
  },
  // Une piste est donnée.
  indice: (s, t) => {
    cloche(s, t, 988, 0.4, 0.15);
    cloche(s, t + 0.12, 740, 0.6, 0.15);
  },
  // Un pas sur le plancher.
  pas: (s, t) => {
    s.souffle(t, 'lowpass', 340, 0, 0.8, 0.09, 0.7, null, 0.008);
    s.souffle(t, 'bandpass', 800, 0, 1, 0.04, 0.18);
  },
};
