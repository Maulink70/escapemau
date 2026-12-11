// Interface posée par-dessus la scène : accueil, pause, bouton retour,
// messages, menu de test caché.
import type { Jeu, Mode } from '../moteur/jeu';
import type { ObjetInteractif } from '../niveaux/types';

declare const __VERSION__: string;

function el<T extends HTMLElement>(id: string): T {
  const e = document.getElementById(id);
  if (!e) throw new Error(`Élément manquant : #${id}`);
  return e as T;
}

export class Interface {
  private hud = el<HTMLDivElement>('hud');
  private accueil = el<HTMLDivElement>('accueil');
  private pause = el<HTMLDivElement>('pause');
  private btnRetour = el<HTMLButtonElement>('btn-retour');
  private zoneMessage = el<HTMLDivElement>('message');
  private zoneLieu = el<HTMLDivElement>('lieu');
  private menuTest = el<HTMLDivElement>('menu-test');
  private minuterieMessage = 0;
  private minuterieLieu = 0;
  private jeu!: Jeu;
  private appuisVersion: number[] = [];

  brancher(jeu: Jeu, options: { mettreAJour: () => void }): void {
    this.jeu = jeu;
    const version = `Version ${__VERSION__}`;
    el('version').textContent = version;
    el('version-pause').textContent = version;

    el('btn-jouer').addEventListener('click', () => this.jouer());
    el('btn-menu').addEventListener('click', () => this.ouvrirPause());
    el('btn-reprendre').addEventListener('click', () => this.fermerPause());
    el('btn-accueil').addEventListener('click', () => {
      this.pause.hidden = true;
      this.hud.hidden = true;
      this.menuTest.hidden = true;
      this.accueil.hidden = false;
    });
    el('btn-maj').addEventListener('click', options.mettreAJour);
    this.btnRetour.addEventListener('click', () => jeu.retour());
    el('test-fermer').addEventListener('click', () => (this.menuTest.hidden = true));

    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (!this.pause.hidden) this.fermerPause();
      else if (!this.accueil.hidden) return;
      else if (jeu.etat().mode === 'zoom') jeu.retour();
      else this.ouvrirPause();
    });

    // Menu de test caché : cinq appuis rapides sur le numéro de version,
    // ou « ?test » dans l'adresse (retenu sur l'appareil ; « ?test=0 » l'oublie).
    for (const id of ['version', 'version-pause']) {
      el(id).addEventListener('click', () => this.compterAppuiVersion());
    }
    const parametres = new URLSearchParams(location.search);
    if (parametres.has('test')) {
      if (parametres.get('test') === '0') localStorage.removeItem('escapemau-test');
      else localStorage.setItem('escapemau-test', '1');
    }
    this.construireMenuTest();
  }

  private modeTest(): boolean {
    return localStorage.getItem('escapemau-test') === '1';
  }

  private compterAppuiVersion(): void {
    const t = performance.now();
    this.appuisVersion = this.appuisVersion.filter((a) => t - a < 2500);
    this.appuisVersion.push(t);
    if (this.appuisVersion.length >= 5) {
      this.appuisVersion = [];
      localStorage.setItem('escapemau-test', '1');
      this.message('Menu de test activé.');
      if (!this.pause.hidden) this.fermerPause();
      if (this.accueil.hidden) this.menuTest.hidden = false;
    }
  }

  private jouer(): void {
    this.accueil.hidden = true;
    this.hud.hidden = false;
    this.menuTest.hidden = !this.modeTest();
    this.pleinEcranSurTelephone();
  }

  /** Sur téléphone, on passe en plein écran à l'horizontale quand c'est permis. */
  private pleinEcranSurTelephone(): void {
    const petit = Math.min(window.innerWidth, window.innerHeight) < 500;
    const tactile = window.matchMedia('(pointer: coarse)').matches;
    if (!petit || !tactile || document.fullscreenElement) return;
    const racine = document.documentElement;
    racine
      .requestFullscreen?.()
      .then(() => (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.('landscape'))
      .catch(() => undefined);
  }

  private ouvrirPause(): void {
    this.pause.hidden = false;
  }

  private fermerPause(): void {
    this.pause.hidden = true;
  }

  proposerMiseAJour(): void {
    el('btn-maj').hidden = false;
  }

  message(texte: string, duree = 3200): void {
    this.zoneMessage.textContent = texte;
    this.zoneMessage.classList.add('visible');
    window.clearTimeout(this.minuterieMessage);
    this.minuterieMessage = window.setTimeout(() => this.zoneMessage.classList.remove('visible'), duree);
  }

  lieu(nom: string): void {
    this.zoneLieu.textContent = nom;
    this.zoneLieu.classList.add('visible');
    window.clearTimeout(this.minuterieLieu);
    this.minuterieLieu = window.setTimeout(() => this.zoneLieu.classList.remove('visible'), 1800);
  }

  mode(mode: Mode, objet: ObjetInteractif | null): void {
    this.btnRetour.hidden = mode !== 'zoom';
    if (mode === 'zoom' && objet) this.lieu(objet.nom);
  }

  private construireMenuTest(): void {
    const contenu = el('test-contenu');
    contenu.textContent = '';
    const section = (titre: string): HTMLDivElement => {
      const h = document.createElement('h3');
      h.textContent = titre;
      const rang = document.createElement('div');
      rang.className = 'rang';
      contenu.append(h, rang);
      return rang;
    };
    const bouton = (rang: HTMLElement, texte: string, action: () => void, id?: string): void => {
      const b = document.createElement('button');
      b.textContent = texte;
      if (id) b.dataset.test = id;
      b.addEventListener('click', action);
      rang.append(b);
    };

    const lumiere = section('Lumière');
    bouton(lumiere, 'Allumer', () => this.jeu.allumer(true), 'allumer');
    bouton(lumiere, 'Éteindre', () => this.jeu.allumer(false), 'eteindre');

    const lieux = section('Aller à');
    for (const l of this.jeu.listeLieux()) {
      bouton(lieux, `${l.id} · ${l.nom}`, () => {
        if (this.jeu.etat().mode === 'zoom') this.jeu.retour();
        else this.jeu.allerA(l.id);
      });
    }

    const objets = section('Zoomer sur');
    for (const o of this.jeu.listeObjets()) {
      bouton(objets, o.nom, () => this.jeu.zoomerSur(o));
    }

    const divers = section('Divers');
    bouton(divers, 'Recommencer', () => this.jeu.recommencer());
    bouton(divers, 'Quitter le mode test', () => {
      localStorage.removeItem('escapemau-test');
      this.menuTest.hidden = true;
    });

    const infos = document.createElement('div');
    infos.className = 'infos';
    contenu.append(infos);
    window.setInterval(() => {
      if (this.menuTest.hidden) return;
      const e = this.jeu.etat();
      infos.textContent = `${e.imagesParSeconde} images/s · finesse ${e.ratioPixels.toFixed(2)} · lieu ${e.lieu} · ${e.mode}`;
    }, 500);
  }
}
