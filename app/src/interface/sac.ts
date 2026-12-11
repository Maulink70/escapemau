// Le sac à l'écran : la petite icône en bas à gauche, le panneau qui s'ouvre en
// grand, l'objet gardé en main, et le geste « glisser un objet » (sur un autre
// objet du sac pour les assembler, ou hors du sac pour s'en servir sur le décor).
import type { EtatSac, Jeu } from '../moteur/jeu';

const SEUIL = 9; // pixels avant de considérer qu'on fait glisser l'objet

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
  enCours: boolean;
  /** Vrai si le geste part de l'objet gardé en main (le sac est fermé). */
  depuisLaMain: boolean;
  /** Vrai dès que le doigt est sorti du panneau du sac. */
  sorti: boolean;
}

export class SacUI {
  private bouton = el<HTMLButtonElement>('btn-sac');
  private nombre = el<HTMLSpanElement>('sac-nombre');
  private calque = el<HTMLDivElement>('sac');
  private panneau = el<HTMLDivElement>('sac-panneau');
  private grille = el<HTMLDivElement>('sac-grille');
  private vide = el<HTMLParagraphElement>('sac-vide');
  private fiche = el<HTMLDivElement>('sac-fiche');
  private aide = document.querySelector<HTMLParagraphElement>('.sac-aide')!;
  private enMain = el<HTMLDivElement>('en-main');
  private fantome = el<HTMLImageElement>('fantome');
  private etat: EtatSac = { articles: [], selection: null, enMain: null, ouvert: false };
  private glisse: Glisse | null = null;
  private jeu!: Jeu;

  brancher(jeu: Jeu): void {
    this.jeu = jeu;
    this.bouton.addEventListener('click', () => jeu.ouvrirSac());
    el('sac-fermer').addEventListener('click', () => jeu.fermerSac());
    el('sac-en-main').addEventListener('click', () => {
      if (!this.etat.selection) return;
      jeu.prendreEnMain(this.etat.selection);
      jeu.fermerSac();
    });
    el('en-main-ranger').addEventListener('click', (e) => {
      e.stopPropagation();
      jeu.prendreEnMain(null);
    });

    this.grille.addEventListener('pointerdown', (e) => {
      const caseVisee = (e.target as HTMLElement).closest<HTMLElement>('.case');
      if (caseVisee?.dataset.article) this.commencer(e, caseVisee.dataset.article, false);
    });
    this.enMain.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement).closest('#en-main-ranger')) return;
      if (this.etat.enMain) this.commencer(e, this.etat.enMain, true);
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

    // Pendant qu'on glisse un objet hors du sac, le panneau reste là (effacé) jusqu'au lâcher.
    this.calque.hidden = !etat.ouvert && !this.glisse?.sorti;
    this.calque.classList.toggle('hors', !etat.ouvert);

    this.vide.hidden = etat.articles.length > 0;
    this.aide.hidden = etat.articles.length === 0;
    if (!this.glisse) this.dessinerGrille();
    else this.marquer();

    const choisi = etat.articles.find((a) => a.id === etat.selection);
    this.fiche.hidden = !choisi;
    if (choisi) {
      el('sac-nom').textContent = choisi.nom;
      el('sac-description').textContent = choisi.description;
    }

    const tenu = etat.articles.find((a) => a.id === etat.enMain);
    this.enMain.hidden = !tenu;
    if (tenu) {
      el<HTMLImageElement>('en-main-image').src = tenu.vignette;
      el('en-main-nom').textContent = tenu.nom;
    }
  }

  private dessinerGrille(): void {
    this.grille.textContent = '';
    for (const a of this.etat.articles) {
      const b = document.createElement('button');
      b.className = 'case';
      b.dataset.article = a.id;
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
      c.classList.toggle('choisie', id === this.etat.selection);
      c.classList.toggle('glissee', this.glisse?.enCours === true && id === this.glisse.article);
      c.classList.toggle('survolee', survolee !== null && id === survolee);
    }
  }

  // ---------- Glisser un objet ----------

  private commencer(e: PointerEvent, article: string, depuisLaMain: boolean): void {
    if (this.glisse) return;
    this.glisse = {
      article,
      pointeur: e.pointerId,
      departX: e.clientX,
      departY: e.clientY,
      enCours: false,
      depuisLaMain,
      sorti: depuisLaMain,
    };
    e.preventDefault();
  }

  private caseSous(x: number, y: number): string | null {
    const dessous = document.elementFromPoint(x, y);
    return dessous?.closest<HTMLElement>('.case')?.dataset.article ?? null;
  }

  private dansLePanneau(x: number, y: number): boolean {
    const r = this.panneau.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  }

  private bouger(e: PointerEvent): void {
    const g = this.glisse;
    if (!g || e.pointerId !== g.pointeur) return;
    if (!g.enCours) {
      if (Math.hypot(e.clientX - g.departX, e.clientY - g.departY) < SEUIL) return;
      g.enCours = true;
      const a = this.etat.articles.find((x) => x.id === g.article);
      if (a) this.fantome.src = a.vignette;
      this.fantome.hidden = false;
    }
    this.fantome.style.left = `${e.clientX}px`;
    this.fantome.style.top = `${e.clientY}px`;
    if (!g.sorti && !this.dansLePanneau(e.clientX, e.clientY)) {
      // Le doigt quitte le sac avec l'objet : le sac se referme pour laisser voir la pièce.
      g.sorti = true;
      this.jeu.fermerSac();
    }
    const cible = g.sorti ? null : this.caseSous(e.clientX, e.clientY);
    this.marquer(cible && cible !== g.article ? cible : null);
  }

  private lacher(e: PointerEvent): void {
    const g = this.glisse;
    if (!g || e.pointerId !== g.pointeur) return;
    this.glisse = null;
    this.fantome.hidden = true;
    if (!g.enCours) {
      // Simple appui : on choisit l'objet (ou on rouvre le sac depuis l'objet en main).
      if (g.depuisLaMain) {
        this.jeu.selectionner(g.article);
        this.jeu.ouvrirSac();
      } else {
        this.jeu.selectionner(g.article);
      }
      return;
    }
    if (g.sorti) {
      this.jeu.utiliserA(g.article, e.clientX, e.clientY);
      this.afficher(this.etat);
      return;
    }
    const cible = this.caseSous(e.clientX, e.clientY);
    if (cible && cible !== g.article) this.jeu.assembler(g.article, cible);
    this.dessinerGrille();
  }

  private abandonner(e: PointerEvent): void {
    const g = this.glisse;
    if (!g || e.pointerId !== g.pointeur) return;
    this.glisse = null;
    this.fantome.hidden = true;
    this.afficher(this.etat);
  }
}
