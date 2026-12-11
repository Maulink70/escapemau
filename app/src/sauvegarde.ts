// Sauvegarde sur l'appareil (stockage du navigateur) : les joueurs, et pour
// chacun sa progression niveau par niveau. Rien ne quitte l'appareil.
import type { Geste, Partie, Qualite } from './moteur/jeu';

const CLE = 'escapemau-sauvegarde-v1';

/** Progression d'un joueur dans un niveau. */
export interface FicheNiveau {
  termine: boolean;
  /** Meilleur temps (secondes) et indices utilisés cette fois-là. */
  meilleurTemps: number | null;
  indices: number | null;
  /** Partie laissée en cours, à reprendre. */
  partie: Partie | null;
}

export interface Joueur {
  id: string;
  prenom: string;
  niveaux: Record<string, FicheNiveau>;
  /** Les gestes que le jeu n'a plus besoin de lui montrer. */
  gestes?: Geste[];
}

/** Réglages de l'appareil, communs à tous les joueurs. */
export interface Reglages {
  son: boolean;
  qualite: Qualite;
}

interface Donnees {
  version: 1;
  joueurs: Joueur[];
  /** Le dernier joueur choisi sur cet appareil. */
  dernier: string | null;
  reglages?: Partial<Reglages>;
}

function vide(): Donnees {
  return { version: 1, joueurs: [], dernier: null };
}

function ficheVide(): FicheNiveau {
  return { termine: false, meilleurTemps: null, indices: null, partie: null };
}

export class Sauvegarde {
  private donnees: Donnees = vide();

  constructor() {
    try {
      const brut = localStorage.getItem(CLE);
      const lu = brut ? (JSON.parse(brut) as Donnees) : null;
      if (lu && lu.version === 1 && Array.isArray(lu.joueurs)) this.donnees = lu;
    } catch {
      // Stockage illisible ou interdit : on repart de zéro, le jeu reste jouable.
    }
  }

  private ecrire(): void {
    try {
      localStorage.setItem(CLE, JSON.stringify(this.donnees));
    } catch {
      // Stockage plein ou interdit (navigation privée) : la partie continue sans être gardée.
    }
  }

  joueurs(): Joueur[] {
    return this.donnees.joueurs;
  }

  reglages(): Reglages {
    const r = this.donnees.reglages ?? {};
    const qualite = (['auto', 'basse', 'moyenne', 'haute'] as Qualite[]).find((q) => q === r.qualite) ?? 'auto';
    return { son: r.son !== false, qualite };
  }

  regler(changement: Partial<Reglages>): void {
    this.donnees.reglages = { ...this.reglages(), ...changement };
    this.ecrire();
  }

  /** Les gestes que le joueur courant connaît déjà. */
  gestes(): Geste[] {
    return this.courant()?.gestes ?? [];
  }

  apprendreGeste(geste: Geste): void {
    const joueur = this.courant();
    if (!joueur || joueur.gestes?.includes(geste)) return;
    joueur.gestes = [...(joueur.gestes ?? []), geste];
    this.ecrire();
  }

  /** Le joueur choisi, s'il existe encore. */
  courant(): Joueur | null {
    return this.donnees.joueurs.find((j) => j.id === this.donnees.dernier) ?? null;
  }

  choisir(id: string | null): void {
    this.donnees.dernier = id;
    this.ecrire();
  }

  /** Crée un joueur (ou retrouve celui qui porte déjà ce prénom) et le choisit. */
  creer(prenom: string): Joueur | null {
    const propre = prenom.trim().replace(/\s+/g, ' ').slice(0, 16);
    if (!propre) return null;
    let joueur = this.donnees.joueurs.find((j) => j.prenom.toLocaleLowerCase('fr') === propre.toLocaleLowerCase('fr'));
    if (!joueur) {
      joueur = { id: `j${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`, prenom: propre, niveaux: {} };
      this.donnees.joueurs.push(joueur);
    }
    this.donnees.dernier = joueur.id;
    this.ecrire();
    return joueur;
  }

  supprimer(id: string): void {
    this.donnees.joueurs = this.donnees.joueurs.filter((j) => j.id !== id);
    if (this.donnees.dernier === id) this.donnees.dernier = null;
    this.ecrire();
  }

  /** La fiche du joueur courant pour ce niveau (vide s'il n'y a pas de joueur). */
  fiche(numero: number): FicheNiveau {
    const joueur = this.courant();
    if (!joueur) return ficheVide();
    return (joueur.niveaux[String(numero)] ??= ficheVide());
  }

  /** Un niveau s'ouvre quand le précédent est terminé. */
  debloque(numero: number): boolean {
    return numero <= 1 || this.fiche(numero - 1).termine;
  }

  /** Garde la partie en cours (ou l'efface avec `null`). */
  garderPartie(numero: number, partie: Partie | null): void {
    if (!this.courant()) return;
    this.fiche(numero).partie = partie;
    this.ecrire();
  }

  /** Niveau réussi : retient le meilleur temps. Dit si c'est un record. */
  terminer(numero: number, temps: number, indices: number): { record: boolean; premiere: boolean } {
    const fiche = this.fiche(numero);
    const premiere = !fiche.termine;
    const record = fiche.meilleurTemps === null || temps < fiche.meilleurTemps;
    fiche.termine = true;
    fiche.partie = null;
    if (record) {
      fiche.meilleurTemps = temps;
      fiche.indices = indices;
    }
    if (this.courant()) this.ecrire();
    return { record, premiere };
  }
}

/** « 4:07 », ou « 1:02:15 » au-delà d'une heure. */
export function duree(secondes: number): string {
  const s = Math.max(0, Math.floor(secondes));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const reste = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${reste}` : `${m}:${reste}`;
}
