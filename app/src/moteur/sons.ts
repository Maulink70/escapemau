// Les sons du jeu, fabriqués sur place par le navigateur (Web Audio) : souffle
// filtré et petites notes. Aucun fichier à charger, donc rien à télécharger et
// tout marche hors ligne. Le son ne démarre qu'au premier geste du joueur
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

export class Sons {
  private ctx: AudioContext | null = null;
  private maitre: GainNode | null = null;
  private voixAmbiance: GainNode | null = null;
  private ambianceMontee = false;
  private tampon: AudioBuffer | null = null;
  private actif = true;
  private ambianceVoulue = false;
  private battement = 0;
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
    // Le tic-tac de l'horloge, très discret, tant que l'ambiance joue.
    window.setInterval(() => this.ticTac(), 1000);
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
    if (!ctx || !this.maitre || !this.tampon) return;
    if (!this.ambianceMontee) {
      if (!this.ambianceVoulue) return;
      this.ambianceMontee = true;
      this.voixAmbiance = ctx.createGain();
      this.voixAmbiance.gain.value = 0;
      this.voixAmbiance.connect(this.maitre);
      // Un souffle grave, qui enfle et retombe lentement : le vent derrière la fenêtre.
      const source = ctx.createBufferSource();
      source.buffer = this.tampon;
      source.loop = true;
      const filtre = ctx.createBiquadFilter();
      // Assez haut pour sortir d'un haut-parleur de téléphone, assez sourd pour rester un fond.
      filtre.type = 'bandpass';
      filtre.frequency.value = 420;
      filtre.Q.value = 0.5;
      const niveau = ctx.createGain();
      niveau.gain.value = 0.16;
      const lent = ctx.createOscillator();
      lent.frequency.value = 0.07;
      const profondeur = ctx.createGain();
      profondeur.gain.value = 0.08;
      lent.connect(profondeur).connect(niveau.gain);
      source.connect(filtre).connect(niveau).connect(this.voixAmbiance);
      source.start();
      lent.start();
    }
    this.voixAmbiance?.gain.setTargetAtTime(this.ambianceVoulue ? 1 : 0, ctx.currentTime, 0.5);
  }

  private ticTac(): void {
    if (!this.ambianceVoulue || !this.actif || !this.ctx || this.ctx.state !== 'running' || !this.voixAmbiance) return;
    this.battement = 1 - this.battement;
    const t = this.ctx.currentTime + 0.02;
    this.souffle(t, 'bandpass', this.battement ? 2500 : 1900, 0, 5, 0.03, 0.1, this.voixAmbiance);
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
