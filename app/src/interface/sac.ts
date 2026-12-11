// Le sac à l'écran : une icône toujours affichée en bas à gauche et, quand on
// appuie dessus, un petit cadre au-dessus d'elle avec un carré par objet. Un
// appui sur un carré amène l'objet devant les yeux ; on peut aussi faire glisser
// un carré sur un autre (pour assembler les deux objets) ou sur le décor (pour
// s'en servir).
import type { EtatSac, Jeu } from '../moteur/jeu';

/** Pixels avant de considérer qu'on fait glisser l'objet (un doigt tremble plus qu'une souris). */
const SEUIL_SOURIS = 9;
const SEUIL_DOIGT = 16;

function el<T extends HTMLElement>(id: string): T {
  const e = document.getElementById(id);
  if (!e) throw new Error(`Élément manquant : #${id}`);
  return e as T;
}

interface Glisse {
  article: string;
  pointeur: number;
  departX: number;
  departY: number;
  seuil: number;
  enCours: boolean;
}

export class SacUI {
  private bouton = el<HTMLButtonElement>('btn-sac');
  private nombre = el<HTMLSpanElement>('sac-nombre');
  private barre = el<HTMLDivElement>('sac');
  private grille = el<HTMLDivElement>('sac-grille');
  private vide = el<HTMLParagraphElement>('sac-vide');
  private fantome = el<HTMLImageElement>('fantome');
  private etat: EtatSac = { articles: [], ouvert: false };
  private glisse: Glisse | null = null;
  private jeu!: Jeu;

  brancher(jeu: Jeu): void {
    this.jeu = jeu;
    this.bouton.addEventListener('click', () => {
      if (this.etat.ouvert) jeu.fermerSac();
      else jeu.ouvrirSac();
    });
    el<HTMLButtonElement>('sac-fermer').addEventListener('click', () => jeu.fermerSac());
    this.grille.addEventListener('pointerdown', (e) => {
      const caseVisee = (e.target as HTMLElement).closest<HTMLElement>('.case');
      if (caseVisee?.dataset.article) this.commencer(e, caseVisee.dataset.article);
    });
    window.addEventListener('pointermove', (e) => this.bouger(e));
    window.addEventListener('pointerup', (e) => this.lacher(e));
    window.addEventListener('pointercancel', (e) => this.abandonner(e));
  }

  /** Le moteur annonce un changement du sac. */
  afficher(etat: EtatSac): void {
    const avant = this.etat.articles.length;
    this.etat = etat;
    this.nombre.hidden = etat.articles.length === 0;
    this.nombre.textContent = String(etat.articles.length);
    if (etat.articles.length > avant) {
      this.bouton.classList.remove('recu');
      void this.bouton.offsetWidth; // relance l'animation
      this.bouton.classList.add('recu');
    }
    this.barre.hidden = !etat.ouvert;
    this.vide.hidden = etat.articles.length > 0;
    this.bouton.classList.toggle('ouvert', etat.ouvert);
    this.bouton.setAttribute('aria-label', etat.ouvert ? 'Fermer le sac' : 'Ouvrir le sac');
    if (this.glisse && !etat.ouvert) this.abandonnerGlisse();
    if (!this.glisse) this.dessinerGrille();
    else this.marquer();
  }

  /** Vrai si ce point de l'écran est sur l'icône du sac ou sur son cadre ouvert. */
  contient(x: number, y: number): boolean {
    const dessous = document.elementFromPoint(x, y);
    return dessous?.closest('#btn-sac, #sac') != null;
  }

  private dessinerGrille(): void {
    this.grille.textContent = '';
    for (const a of this.etat.articles) {
      const b = document.createElement('button');
      b.className = 'case';
      b.dataset.article = a.id;
      b.title = a.nom;
      b.setAttribute('aria-label', a.nom);
      const image = document.createElement('img');
      image.src = a.vignette;
      image.alt = '';
      image.draggable = false;
      b.append(image);
      this.grille.append(b);
    }
    this.marquer();
  }

  private marquer(survolee: string | null = null): void {
    for (const c of this.grille.querySelectorAll<HTMLElement>('.case')) {
      const id = c.dataset.article;
      c.classList.toggle('glissee', this.glisse?.enCours === true && id === this.glisse.article);
      c.classList.toggle('survolee', survolee !== null && id === survolee);
    }
  }

  // ---------- Glisser un carré ----------

  private commencer(e: PointerEvent, article: string): void {
    if (this.glisse) return;
    const seuil = e.pointerType === 'mouse' ? SEUIL_SOURIS : SEUIL_DOIGT;
    this.glisse = { article, pointeur: e.pointerId, departX: e.clientX, departY: e.clientY, seuil, enCours: false };
    e.preventDefault();
  }

  private caseSous(x: number, y: number): string | null {
    const dessous = document.elementFromPoint(x, y);
    return dessous?.closest<HTMLElement>('.case')?.dataset.article ?? null;
  }

  private bouger(e: PointerEvent): void {
    const g = this.glisse;
    if (!g || e.pointerId !== g.pointeur) return;
    if (!g.enCours) {
      if (Math.hypot(e.clientX - g.departX, e.clientY - g.departY) < g.seuil) return;
      g.enCours = true;
      const a = this.etat.articles.find((x) => x.id === g.article);
      if (a) this.fantome.src = a.vignette;
      this.fantome.hidden = false;
    }
    this.fantome.style.left = `${e.clientX}px`;
    this.fantome.style.top = `${e.clientY}px`;
    const cible = this.caseSous(e.clientX, e.clientY);
    this.marquer(cible && cible !== g.article ? cible : null);
  }

  private lacher(e: PointerEvent): void {
    const g = this.glisse;
    if (!g || e.pointerId !== g.pointeur) return;
    this.glisse = null;
    this.fantome.hidden = true;
    const cible = this.caseSous(e.clientX, e.clientY);
    if (!g.enCours || cible === g.article) {
      // Simple appui (ou doigt qui a à peine bougé) : l'objet vient devant les yeux, et le sac se referme.
      this.jeu.montrerArticle(g.article);
      return;
    }
    if (cible) this.jeu.assembler(g.article, cible);
    else if (!this.contient(e.clientX, e.clientY)) this.jeu.utiliserA(g.article, e.clientX, e.clientY);
    this.dessinerGrille();
  }

  private abandonner(e: PointerEvent): void {
    if (this.glisse && e.pointerId === this.glisse.pointeur) this.abandonnerGlisse();
  }

  private abandonnerGlisse(): void {
    this.glisse = null;
    this.fantome.hidden = true;
    this.dessinerGrille();
  }
}
