import { registerSW } from 'virtual:pwa-register';
import { Jeu } from './moteur/jeu';
import { creerNiveau1 } from './niveaux/niveau1';
import { Interface } from './interface/interface';

const canvas = document.getElementById('scene') as HTMLCanvasElement;
const ui = new Interface();

const jeu = new Jeu(canvas, creerNiveau1(), {
  message: (texte) => ui.message(texte),
  lieu: (nom) => ui.lieu(nom),
  mode: (mode, objet) => ui.mode(mode, objet),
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
