// Interface posée par-dessus la scène : choix du joueur, accueil, niveaux,
// pause, fin de niveau, bouton retour, messages, sac, carnet, objet tenu
// devant les yeux, menu de test caché. Elle tient aussi la sauvegarde.
import type { EtatExamen, EtatIndice, EtatSac, Geste, Jeu, Mode, Qualite, ResultatNiveau } from '../moteur/jeu';
import { imageSymbole } from '../moteur/formes';
import type { EntreeCarnet, ObjetInteractif } from '../niveaux/types';
import { creerEntreeNiveau2 } from '../niveaux/niveau2';
import { Sauvegarde, duree } from '../sauvegarde';
import { Gestes } from './gestes';
import { SacUI } from './sac';

declare const __VERSION__: string;

function el<T extends HTMLElement>(id: string): T {
  const e = document.getElementById(id);
  if (!e) throw new Error(`Élément manquant : #${id}`);
  return e as T;
}

function balise<K extends keyof HTMLElementTagNameMap>(nom: K, classe: string, texte = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(nom);
  if (classe) e.className = classe;
  if (texte) e.textContent = texte;
  return e;
}

type Ecran = 'joueurs' | 'accueil' | 'niveaux' | 'suite' | 'fin' | 'bientot';

/** Le seul niveau jouable pour l'instant ; le suivant est annoncé. */
const NIVEAU = 1;

export class Interface {
  private hud = el<HTMLDivElement>('hud');
  private ecrans: Record<Ecran, HTMLDivElement> = {
    joueurs: el<HTMLDivElement>('joueurs'),
    accueil: el<HTMLDivElement>('accueil'),
    niveaux: el<HTMLDivElement>('niveaux'),
    suite: el<HTMLDivElement>('suite'),
    fin: el<HTMLDivElement>('fin'),
    bientot: el<HTMLDivElement>('bientot'),
  };
  private pause = el<HTMLDivElement>('pause');
  private panneauCarnet = el<HTMLDivElement>('carnet');
  private btnRetour = el<HTMLButtonElement>('btn-retour');
  private btnMenu = el<HTMLButtonElement>('btn-menu');
  private zoneMessage = el<HTMLDivElement>('message');
  private zoneLieu = el<HTMLDivElement>('lieu');
  private chrono = el<HTMLDivElement>('chrono');
  private menuTest = el<HTMLDivElement>('menu-test');
  private actionsExamen = el<HTMLDivElement>('examen-actions');
  private btnExamen = el<HTMLButtonElement>('btn-examen');
  private descriptionExamen = el<HTMLParagraphElement>('examen-description');
  private btnCarnet = el<HTMLButtonElement>('btn-carnet');
  private btnIndice = el<HTMLButtonElement>('btn-indice');
  private panneauIndices = el<HTMLDivElement>('indices');
  private bulleCarnet = el<HTMLDivElement>('carnet-bulle');
  private btnRecommencer = el<HTMLButtonElement>('btn-recommencer');
  private sacUI = new SacUI();
  private sauvegarde = new Sauvegarde();
  private gestes = new Gestes(el('geste'), (geste) => this.sauvegarde.apprendreGeste(geste));
  private modeCourant: Mode = 'piece';
  private examenCourant: EtatExamen | null = null;
  private sacOuvert = false;
  /** Vrai pendant qu'on joue (ni accueil, ni écran de fin). */
  private enJeu = false;
  private entreesCarnet: EntreeCarnet[] = [];
  private minuterieMessage = 0;
  private minuterieLieu = 0;
  private minuterieBulle = 0;
  private minuterieSauvegarde = 0;
  private minuterieRecommencer = 0;
  private jeu!: Jeu;
  private appuisVersion: number[] = [];

  brancher(jeu: Jeu, options: { mettreAJour: () => void }): void {
    this.jeu = jeu;
    const version = `Version ${__VERSION__}`;
    for (const id of ['version', 'version-pause', 'version-joueurs']) el(id).textContent = version;

    // Choix du joueur
    el<HTMLFormElement>('form-joueur').addEventListener('submit', (e) => {
      e.preventDefault();
      const champ = el<HTMLInputElement>('champ-prenom');
      if (!this.sauvegarde.creer(champ.value)) {
        champ.focus();
        return;
      }
      champ.value = '';
      champ.blur();
      this.ecranAccueil();
    });
    el('btn-changer-joueur').addEventListener('click', () => this.ecranJoueurs());

    // Accueil et niveaux
    el('btn-jouer').addEventListener('click', () => this.lancerNiveau(false));
    el('btn-niveaux').addEventListener('click', () => this.ecranNiveaux());
    el('btn-niveaux-retour').addEventListener('click', () => this.ecranAccueil());
    el('btn-maj').addEventListener('click', options.mettreAJour);

    // Pause
    this.btnMenu.addEventListener('click', () => this.ouvrirPause());
    el('btn-reprendre').addEventListener('click', () => this.fermerPause());
    this.btnRecommencer.addEventListener('click', () => this.demanderRecommencer());
    el('btn-accueil').addEventListener('click', () => {
      this.enregistrer();
      this.quitterLeJeu();
      this.ecranAccueil();
    });

    // Réglages de l'appareil : son et qualité de l'image.
    const reglages = this.sauvegarde.reglages();
    // Le son est en marche d'office : on ne touche à rien tant qu'il n'a pas été coupé.
    if (!reglages.son) jeu.sons.activer(false);
    if (reglages.qualite !== 'auto') jeu.reglerQualite(reglages.qualite);
    for (const bouton of el('choix-son').querySelectorAll('button')) {
      bouton.addEventListener('click', () => {
        const son = bouton.dataset.son === '1';
        this.sauvegarde.regler({ son });
        jeu.sons.activer(son);
        if (son) jeu.sons.jouer('declic');
        this.majReglages();
      });
    }
    for (const bouton of el('choix-qualite').querySelectorAll('button')) {
      bouton.addEventListener('click', () => {
        const qualite = bouton.dataset.qualite as Qualite;
        this.sauvegarde.regler({ qualite });
        jeu.reglerQualite(qualite);
        this.majReglages();
      });
    }
    this.majReglages();

    // Fin de niveau
    el('btn-suite').addEventListener('click', () => this.versLesPortes());
    el('btn-fin-suite').addEventListener('click', () => this.entreeSuivante());
    el('btn-bientot-accueil').addEventListener('click', () => {
      this.jeu.suspendre(true);
      this.ecranAccueil();
    });
    el('btn-fin-rejouer').addEventListener('click', () => this.lancerNiveau(true));

    // En jeu
    this.btnRetour.addEventListener('click', () => jeu.revenir());
    this.btnExamen.addEventListener('click', () => jeu.terminerExamen());
    this.btnCarnet.addEventListener('click', () => this.ouvrirCarnet());
    el('carnet-fermer').addEventListener('click', () => this.fermerCarnet());
    this.panneauCarnet.addEventListener('click', (e) => {
      if (e.target === this.panneauCarnet) this.fermerCarnet();
    });
    this.btnIndice.addEventListener('click', () => this.ouvrirIndices());
    el('indices-fermer').addEventListener('click', () => this.fermerIndices());
    this.panneauIndices.addEventListener('click', (e) => {
      if (e.target === this.panneauIndices) this.fermerIndices();
    });
    el('indices-suivant').addEventListener('click', () => this.pisteSuivante(false));
    el('indices-oui').addEventListener('click', () => this.pisteSuivante(true));
    el('indices-non').addEventListener('click', () => this.afficherIndices(jeu.indice()));
    this.sacUI.brancher(jeu);
    jeu.annoncer();
    jeu.suspendre(true);
    el('test-fermer').addEventListener('click', () => (this.menuTest.hidden = true));

    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (!this.panneauCarnet.hidden) this.fermerCarnet();
      else if (!this.panneauIndices.hidden) this.fermerIndices();
      else if (!this.pause.hidden) this.fermerPause();
      else if (!this.enJeu || this.termine()) return;
      else if (this.sacOuvert || this.examenCourant || jeu.etat().mode === 'zoom' || jeu.etat().porte) jeu.revenir();
      else this.ouvrirPause();
    });

    // La partie s'enregistre toute seule : régulièrement, et quand on quitte le jeu des yeux.
    window.setInterval(() => {
      if (!this.enJeu) return;
      const etat = jeu.etat();
      this.chrono.textContent = duree(etat.temps);
      if (document.hidden) return;
      this.gestes.tic({
        mode: etat.mode,
        proches: etat.proches.length,
        libre:
          this.pause.hidden &&
          this.panneauCarnet.hidden &&
          this.panneauIndices.hidden &&
          !this.examenCourant &&
          !etat.porte &&
          !this.sacOuvert,
      });
      this.compteSauvegarde = (this.compteSauvegarde + 1) % 10;
      if (this.compteSauvegarde === 0) this.enregistrer();
    }, 500);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.enregistrer();
    });
    window.addEventListener('pagehide', () => this.enregistrer());

    // Menu de test caché : cinq appuis rapides sur le numéro de version,
    // ou « ?test » dans l'adresse (retenu sur l'appareil ; « ?test=0 » l'oublie).
    for (const id of ['version', 'version-pause', 'version-joueurs']) {
      el(id).addEventListener('click', () => this.compterAppuiVersion());
    }
    const parametres = new URLSearchParams(location.search);
    if (parametres.has('test')) {
      if (parametres.get('test') === '0') localStorage.removeItem('escapemau-test');
      else localStorage.setItem('escapemau-test', '1');
    }
    this.construireMenuTest();

    // Au lancement : un seul joueur connu, on va droit à l'accueil ; sinon on demande qui joue.
    const joueurs = this.sauvegarde.joueurs();
    if (joueurs.length === 1) {
      this.sauvegarde.choisir(joueurs[0].id);
      this.ecranAccueil();
    } else {
      this.ecranJoueurs();
    }
  }

  private compteSauvegarde = 0;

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
      if (this.enJeu) this.menuTest.hidden = false;
    }
  }

  // ---------- Écrans ----------

  private montrer(ecran: Ecran | null): void {
    // Après une scène de fin, la pièce revient à son état de départ derrière les menus.
    if (ecran !== 'fin' && ecran !== 'suite' && ecran !== 'bientot' && ecran !== null && this.termine()) {
      this.jeu.lancer(null);
      document.body.classList.remove('scene-de-fin');
    }
    for (const [nom, e] of Object.entries(this.ecrans)) e.hidden = nom !== ecran;
  }

  /** « Qui joue ? » : les joueurs connus de l'appareil, et de quoi en ajouter un. */
  private ecranJoueurs(): void {
    const liste = el('liste-joueurs');
    liste.textContent = '';
    for (const joueur of this.sauvegarde.joueurs()) {
      const fiche = joueur.niveaux[String(NIVEAU)];
      const ou = fiche?.termine ? `Niveau ${NIVEAU} terminé` : fiche?.partie ? `Niveau ${NIVEAU} en cours` : 'Nouvelle partie';
      const rang = balise('div', 'joueur');
      const choisir = balise('button', 'joueur-nom');
      choisir.dataset.joueur = joueur.prenom;
      choisir.append(balise('strong', '', joueur.prenom), balise('small', '', ou));
      choisir.addEventListener('click', () => {
        this.sauvegarde.choisir(joueur.id);
        this.ecranAccueil();
      });
      const supprimer = balise('button', 'joueur-suppr', '×');
      supprimer.setAttribute('aria-label', `Supprimer ${joueur.prenom}`);
      supprimer.addEventListener('click', () => {
        // Deux appuis : le premier demande confirmation.
        if (!supprimer.classList.contains('confirme')) {
          supprimer.classList.add('confirme');
          supprimer.textContent = 'Supprimer ?';
          window.setTimeout(() => {
            supprimer.classList.remove('confirme');
            supprimer.textContent = '×';
          }, 3500);
          return;
        }
        this.sauvegarde.supprimer(joueur.id);
        this.ecranJoueurs();
      });
      rang.append(choisir, supprimer);
      liste.append(rang);
    }
    const nouveau = this.sauvegarde.joueurs().length > 0;
    el<HTMLInputElement>('champ-prenom').placeholder = nouveau ? 'Nouveau joueur : ton prénom' : 'Ton prénom';
    el('btn-creer-joueur').textContent = nouveau ? 'Ajouter ce joueur' : "C'est parti";
    this.montrer('joueurs');
  }

  private ecranAccueil(): void {
    const joueur = this.sauvegarde.courant();
    if (!joueur) {
      this.ecranJoueurs();
      return;
    }
    const fiche = this.sauvegarde.fiche(NIVEAU);
    el('accueil-niveau').textContent = `Niveau ${NIVEAU} — ${this.jeu.titreNiveau()}`;
    el('accueil-joueur').textContent = joueur.prenom;
    el('btn-jouer').textContent = fiche.partie ? `Continuer (${duree(fiche.partie.temps)})` : fiche.termine ? 'Rejouer' : 'Jouer';
    this.montrer('accueil');
  }

  /** Les niveaux : cadenas tant que le précédent n'est pas fini, meilleur temps et indices sinon. */
  private ecranNiveaux(): void {
    const liste = el('liste-niveaux');
    liste.textContent = '';
    const fiche = this.sauvegarde.fiche(NIVEAU);
    const carte = (numero: number, titre: string, detail: string, ferme: boolean): HTMLDivElement => {
      const c = balise('div', ferme ? 'niveau ferme' : 'niveau');
      c.dataset.niveau = String(numero);
      const texte = balise('div', 'niveau-texte');
      texte.append(balise('strong', '', `${ferme ? '🔒 ' : ''}Niveau ${numero} — ${titre}`), balise('small', '', detail));
      c.append(texte);
      liste.append(c);
      return c;
    };
    let detail = 'Pas encore commencé';
    if (fiche.termine && fiche.meilleurTemps !== null) {
      const n = fiche.indices ?? 0;
      detail = `Terminé · meilleur temps ${duree(fiche.meilleurTemps)} · ${n} indice${n > 1 ? 's' : ''}`;
      if (fiche.partie) detail += ` · nouvelle partie en cours (${duree(fiche.partie.temps)})`;
    } else if (fiche.partie) {
      detail = `En cours · ${duree(fiche.partie.temps)}`;
    }
    const premier = carte(NIVEAU, this.jeu.titreNiveau(), detail, false);
    const jouer = balise('button', 'bouton-principal', fiche.partie ? 'Continuer' : fiche.termine ? 'Rejouer' : 'Jouer');
    jouer.dataset.action = 'jouer';
    jouer.addEventListener('click', () => this.lancerNiveau(false));
    premier.append(jouer);
    const ouvert = this.sauvegarde.debloque(NIVEAU + 1);
    carte(NIVEAU + 1, 'à venir', ouvert ? 'Débloqué. Il arrive bientôt.' : `Termine le niveau ${NIVEAU} pour l'ouvrir.`, !ouvert);
    this.montrer('niveaux');
  }

  /** Entre dans le niveau : reprend la partie gardée, ou repart du début. */
  private lancerNiveau(deZero: boolean): void {
    if (!this.sauvegarde.courant()) {
      this.ecranJoueurs();
      return;
    }
    const partie = deZero ? null : this.sauvegarde.fiche(NIVEAU).partie;
    if (deZero) this.sauvegarde.garderPartie(NIVEAU, null);
    this.jeu.lancer(partie);
    this.montrer(null);
    document.body.classList.remove('scene-de-fin');
    this.hud.classList.remove('cinema');
    this.hud.hidden = false;
    this.menuTest.hidden = !this.modeTest();
    this.enJeu = true;
    this.chrono.textContent = duree(this.jeu.etat().temps);
    this.jeu.suspendre(false);
    this.gestes.demarrer(this.sauvegarde.gestes());
    this.pleinEcranSurTelephone();
  }

  private quitterLeJeu(): void {
    this.enJeu = false;
    this.jeu.suspendre(true);
    this.pause.hidden = true;
    this.panneauCarnet.hidden = true;
    this.panneauIndices.hidden = true;
    this.gestes.arreter();
    this.hud.hidden = true;
    this.menuTest.hidden = true;
  }

  /** Garde la partie en cours sur l'appareil. */
  private enregistrer(): void {
    window.clearTimeout(this.minuterieSauvegarde);
    if (!this.enJeu || this.termine()) return;
    this.sauvegarde.garderPartie(NIVEAU, this.jeu.partie());
  }

  /** Le moteur signale un changement : on enregistre dans un instant (plusieurs changements d'affilée = une écriture). */
  changement(): void {
    window.clearTimeout(this.minuterieSauvegarde);
    this.minuterieSauvegarde = window.setTimeout(() => this.enregistrer(), 400);
  }

  /** La scène de fin est terminée : résultat, meilleur temps, niveau suivant. */
  fin(resultat: ResultatNiveau): void {
    const { record, premiere } = this.sauvegarde.terminer(NIVEAU, resultat.temps, resultat.indices);
    const meilleur = this.sauvegarde.fiche(NIVEAU).meilleurTemps ?? resultat.temps;
    this.quitterLeJeu();
    el('fin-niveau').textContent = `Niveau ${NIVEAU} terminé`;
    el('fin-temps').textContent = duree(resultat.temps);
    el('fin-indices').textContent = String(resultat.indices);
    el('fin-record').textContent = premiere ? '' : record ? 'Nouveau meilleur temps !' : `Ton meilleur temps : ${duree(meilleur)}.`;
    el('fin-record').hidden = premiere;
    el('fin-suite').textContent = `Le niveau ${NIVEAU + 1} est débloqué.`;
    // Le niveau a une suite : une phrase d'abord, puis le joueur choisit sa porte.
    const texte = this.jeu.suite();
    el('suite-texte').textContent = texte ?? '';
    this.montrer(texte ? 'suite' : 'fin');
  }

  /** Bouton « Suite » : le noir se lève, le joueur est devant les portes. */
  private versLesPortes(): void {
    if (!this.jeu.versLesPortes()) {
      this.montrer('fin');
      return;
    }
    this.montrer(null);
    document.body.classList.remove('scene-de-fin');
    this.hud.hidden = false;
    this.jeu.suspendre(false);
  }

  /** Le joueur a poussé une porte qui mène à un niveau : le résultat du niveau qu'il vient de finir. */
  porte(porte: { nom: string; niveau: number }): void {
    el('fin-suite').textContent = `La porte « ${porte.nom} » mène au niveau ${porte.niveau}.`;
    this.jeu.suspendre(true);
    this.hud.hidden = true;
    this.montrer('fin');
  }

  /**
   * Bouton « Suite » de l'écran de fin : l'entrée du niveau suivant se joue (la porte s'ouvre, on découvre
   * la salle), puis un petit cadre annonce que ce niveau arrive bientôt.
   */
  private entreeSuivante(): void {
    if (!this.jeu.jouerEntree(creerEntreeNiveau2(), () => this.montrer('bientot'))) {
      this.ecranAccueil();
      return;
    }
    this.montrer(null);
    document.body.classList.remove('scene-de-fin');
    this.hud.hidden = true;
    this.jeu.suspendre(false);
  }

  /** Vrai une fois le niveau réussi (scène de fin, choix d'une porte, entrée du niveau suivant). */
  private termine(): boolean {
    return this.modeCourant === 'fin' || this.modeCourant === 'portes' || this.modeCourant === 'entree';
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

  // ---------- Pause ----------

  private ouvrirPause(): void {
    if (!this.enJeu || this.termine()) return;
    this.jeu.suspendre(true);
    el('pause-temps').textContent = `Temps de jeu : ${duree(this.jeu.etat().temps)}`;
    this.reposerRecommencer();
    this.majReglages();
    this.pause.hidden = false;
    this.enregistrer();
  }

  private fermerPause(): void {
    this.pause.hidden = true;
    if (this.enJeu) this.jeu.suspendre(false);
  }

  /** Les boutons de réglage de la pause montrent ce qui est choisi. */
  private majReglages(): void {
    const reglages = this.sauvegarde.reglages();
    for (const bouton of el('choix-son').querySelectorAll('button')) {
      const choisi = (bouton.dataset.son === '1') === reglages.son;
      bouton.classList.toggle('choisi', choisi);
      bouton.setAttribute('aria-pressed', String(choisi));
    }
    for (const bouton of el('choix-qualite').querySelectorAll('button')) {
      const choisi = bouton.dataset.qualite === reglages.qualite;
      bouton.classList.toggle('choisi', choisi);
      bouton.setAttribute('aria-pressed', String(choisi));
    }
  }

  private reposerRecommencer(): void {
    window.clearTimeout(this.minuterieRecommencer);
    this.btnRecommencer.classList.remove('confirme');
    this.btnRecommencer.textContent = 'Recommencer le niveau';
  }

  /** Recommencer efface la partie en cours : il faut appuyer deux fois. */
  private demanderRecommencer(): void {
    if (!this.btnRecommencer.classList.contains('confirme')) {
      this.btnRecommencer.classList.add('confirme');
      this.btnRecommencer.textContent = 'Tout recommencer ? Appuie encore';
      this.minuterieRecommencer = window.setTimeout(() => this.reposerRecommencer(), 4000);
      return;
    }
    this.reposerRecommencer();
    this.pause.hidden = true;
    this.lancerNiveau(true);
  }

  proposerMiseAJour(): void {
    el('btn-maj').hidden = false;
  }

  // ---------- En jeu ----------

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
    const avant = this.modeCourant;
    this.modeCourant = mode;
    if (mode === 'fin' && avant !== 'fin') {
      // Scène de fin : plus de boutons, puis le noir monte pendant que la caméra passe la porte.
      this.hud.classList.add('cinema');
      document.body.classList.add('scene-de-fin');
    }
    this.majBoutons();
    if (mode === 'zoom' && objet) this.lieu(objet.nom);
  }

  /** Un objet du décor est tenu devant les yeux (ou ne l'est plus). */
  examen(etat: EtatExamen | null): void {
    this.examenCourant = etat;
    this.actionsExamen.hidden = !etat;
    this.hud.classList.toggle('avec-actions', etat !== null);
    if (etat) {
      this.btnExamen.textContent =
        etat.action === 'ranger' ? 'Mettre dans le sac' : etat.action === 'remettre' ? 'Remettre dans le sac' : 'Reposer';
      this.lieu(etat.nom);
    }
    this.descriptionExamen.hidden = !etat?.description;
    this.descriptionExamen.textContent = etat?.description ?? '';
    this.majBoutons();
  }

  /** Vrai si ce point de l'écran est sur l'icône du sac ou sur ses carrés. */
  surLeSac(x: number, y: number): boolean {
    return this.sacUI.contient(x, y);
  }

  sac(etat: EtatSac): void {
    this.sacOuvert = etat.ouvert;
    this.hud.classList.toggle('sac-ouvert', etat.ouvert);
    this.sacUI.afficher(etat);
    this.majBoutons();
  }

  private majBoutons(): void {
    this.btnRetour.hidden = this.modeCourant !== 'zoom' && !this.examenCourant;
    // Pendant qu'on tient un objet devant les yeux, le carnet et les indices s'effacent ; le sac reste là.
    const occupe = this.examenCourant !== null;
    this.btnCarnet.hidden = occupe;
    this.btnIndice.hidden = occupe;
  }

  /** Le joueur vient de faire un geste : la leçon correspondante n'a plus lieu d'être. */
  geste(nom: Geste): void {
    this.gestes.fait(nom);
  }

  // ---------- Carnet ----------

  /** Le carnet a changé ; `nouvelle` = ce qui vient d'être noté. */
  carnet(entrees: EntreeCarnet[], nouvelle: EntreeCarnet | null): void {
    this.entreesCarnet = entrees;
    if (!nouvelle) {
      el('carnet-nouveau').hidden = true;
      this.bulleCarnet.classList.remove('visible');
      return;
    }
    el('carnet-nouveau').hidden = false;
    this.bulleCarnet.textContent = `Noté dans le carnet : ${nouvelle.titre.toLocaleLowerCase('fr')}`;
    this.bulleCarnet.classList.add('visible');
    window.clearTimeout(this.minuterieBulle);
    this.minuterieBulle = window.setTimeout(() => this.bulleCarnet.classList.remove('visible'), 3200);
  }

  private ouvrirCarnet(): void {
    if (!this.enJeu || this.termine()) return;
    const liste = el('carnet-liste');
    liste.textContent = '';
    for (const entree of this.entreesCarnet) {
      const rang = balise('div', 'entree');
      rang.dataset.entree = entree.id;
      if (entree.symbole) {
        const image = balise('img', '');
        image.src = imageSymbole(entree.symbole, '#e3bf6a');
        image.alt = '';
        rang.append(image);
      } else {
        rang.append(balise('div', 'sans-image', '✎'));
      }
      const texte = balise('div', '');
      texte.append(balise('strong', '', entree.titre), balise('p', '', entree.texte));
      rang.append(texte);
      liste.append(rang);
    }
    el('carnet-vide').hidden = this.entreesCarnet.length > 0;
    el('carnet-nouveau').hidden = true;
    this.bulleCarnet.classList.remove('visible');
    this.panneauCarnet.hidden = false;
  }

  private fermerCarnet(): void {
    this.panneauCarnet.hidden = true;
  }

  // ---------- Indices ----------

  private ouvrirIndices(): void {
    if (!this.enJeu || this.termine()) return;
    this.afficherIndices(this.jeu.indice());
    this.panneauIndices.hidden = false;
  }

  private fermerIndices(): void {
    this.panneauIndices.hidden = true;
  }

  /** Demande la piste suivante ; avant la solution, le jeu pose d'abord la question. */
  private pisteSuivante(confirme: boolean): void {
    const etat = this.jeu.indice();
    if (!etat || etat.reste === 0) return;
    if (etat.solutionEnsuite && !confirme) {
      el('indices-question').hidden = false;
      el('indices-suivant').hidden = true;
      el('indices-question').scrollIntoView({ block: 'nearest' });
      return;
    }
    this.afficherIndices(this.jeu.demanderIndice());
    const liste = el('indices-liste');
    liste.lastElementChild?.scrollIntoView({ block: 'nearest' });
  }

  private afficherIndices(etat: EtatIndice | null): void {
    const liste = el('indices-liste');
    const suivant = el<HTMLButtonElement>('indices-suivant');
    const fin = el('indices-fin');
    liste.textContent = '';
    el('indices-question').hidden = true;
    if (!etat) {
      el('indices-etape').textContent = '';
      fin.textContent = 'Il n\'y a plus rien à chercher ici.';
      fin.hidden = false;
      suivant.hidden = true;
      el('indices-compte').textContent = '';
      return;
    }
    el('indices-etape').textContent = etat.titre;
    this.panneauIndices.dataset.etape = etat.etape;
    etat.vus.forEach((texte, i) => {
      const piste = balise('div', i === 2 ? 'piste solution' : 'piste');
      piste.append(balise('small', '', i === 2 ? 'Solution' : `Piste ${i + 1}`), balise('p', '', texte));
      liste.append(piste);
    });
    suivant.hidden = etat.reste === 0;
    suivant.textContent =
      etat.vus.length === 0 ? 'Voir une piste' : etat.solutionEnsuite ? 'Voir la solution' : 'Voir une piste plus précise';
    fin.hidden = etat.reste > 0 && etat.vus.length > 0;
    fin.textContent =
      etat.vus.length === 0
        ? 'Bloqué ? Chaque étape a trois pistes : une vague, une plus précise, puis la solution.'
        : 'Tu as vu toute l\'aide de cette étape.';
    const n = etat.total;
    el('indices-compte').textContent = n === 0 ? 'Aucun indice utilisé pour l\'instant.' : `Indices utilisés : ${n}`;
  }

  // ---------- Menu de test ----------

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

    const etapes = section('Sauter à une étape');
    for (const e of this.jeu.listeEtapes()) {
      bouton(etapes, e.nom, () => this.jeu.sauterA(e.id), `etape-${e.id}`);
    }

    const lumiere = section('Lumière');
    bouton(lumiere, 'Allumer', () => this.jeu.allumer(true), 'allumer');
    bouton(lumiere, 'Éteindre', () => this.jeu.allumer(false), 'eteindre');

    const lieux = section('Aller à');
    for (const l of this.jeu.listeLieux()) {
      bouton(lieux, `${l.id} · ${l.nom}`, () => {
        if (this.jeu.etat().mode === 'zoom') this.jeu.revenir();
        else this.jeu.allerA(l.id);
      });
    }

    const objets = section('Zoomer sur');
    for (const o of this.jeu.listeObjets()) {
      bouton(objets, o.nom, () => {
        // Le niveau peut avoir été reconstruit depuis : on retrouve l'objet par son identifiant.
        const objet = this.jeu.listeObjets().find((x) => x.id === o.id);
        if (objet) this.jeu.zoomerSur(objet);
      });
    }

    const sac = section('Mettre dans le sac');
    for (const a of this.jeu.listeArticles()) {
      bouton(sac, a.nom, () => this.jeu.donner(a.id));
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
      infos.textContent = `${e.imagesParSeconde} images/s · finesse ${e.ratioPixels.toFixed(2)} (${e.qualite}) · lieu ${e.lieu ?? 'libre'} · ${e.mode} · son : ${e.sons.derniers.at(-1) ?? 'aucun'}`;
    }, 500);
  }
}
