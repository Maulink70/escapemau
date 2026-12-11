import { registerSW } from 'virtual:pwa-register';
import { Jeu } from './moteur/jeu';
import { creerNiveau1 } from './niveaux/niveau1';
import { Interface } from './interface/interface';

const canvas = document.getElementById('scene') as HTMLCanvasElement;
const ui = new Interface();

const jeu = new Jeu(canvas, creerNiveau1, {
  message: (texte) => ui.message(texte),
  lieu: (nom) => ui.lieu(nom),
  mode: (mode, objet) => ui.mode(mode, objet),
  sac: (etat) => ui.sac(etat),
  examen: (etat) => ui.examen(etat),
  surLeSac: (x, y) => ui.surLeSac(x, y),
  carnet: (entrees, nouvelle) => ui.carnet(entrees, nouvelle),
  changement: () => ui.changement(),
  fin: (resultat) => ui.fin(resultat),
  porte: (porte) => ui.porte(porte),
  geste: (nom) => ui.geste(nom),
});

// Nouvelle version : jamais de rechargement en pleine partie, un bouton à l'accueil.
const appliquerMiseAJour = registerSW({
  onNeedRefresh() {
    ui.proposerMiseAJour();
  },
});

ui.brancher(jeu, { mettreAJour: () => void appliquerMiseAJour(true) });
jeu.demarrer();

// Pour le menu de test et les tests automatiques.
(window as unknown as { __jeu: Jeu }).__jeu = jeu;
