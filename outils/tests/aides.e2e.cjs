// Test de bout en bout de la livraison 4 : indices à trois paliers (avec la
// question avant la solution), sons fabriqués par le jeu et bouton pour les
// couper, réglage de qualité, apprentissage des gestes (souris et doigt).
// Usage : npm run build && npm test
//         node outils/tests/aides.e2e.cjs http://localhost:4173 [dossier de captures]
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');

const racine = path.resolve(__dirname, '..', '..');
let url = process.argv[2];
const captures = process.argv[3];
let serveur = null;
let echecs = 0;
let total = 0;

function verifier(nom, condition, detail = '') {
  total++;
  if (condition) console.log(`  ✓ ${nom}`);
  else {
    echecs++;
    console.log(`  ✗ ${nom} ${detail}`);
  }
}

async function lancerServeur() {
  serveur = spawn('npx', ['vite', 'preview', '--port', '4173', '--strictPort'], { cwd: racine, stdio: 'ignore' });
  url = 'http://localhost:4173';
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Le jeu compilé ne répond pas sur le port 4173 (npm run build fait ?)');
}

const etat = (p) => p.evaluate(() => window.__jeu.etat());
const aLEcran = (p, id) => p.evaluate((i) => window.__jeu.aLEcran(i), id);
const repos = async (p) => {
  await p.waitForTimeout(150);
  await p.waitForFunction(() => { const e = window.__jeu.etat(); return !e.enTransition && e.mode !== 'deplacement' && !e.examenOccupe; }, null, { timeout: 60000, polling: 100 });
  await p.waitForTimeout(350);
};
const zoomerSur = async (p, id) => {
  await p.evaluate((i) => { const j = window.__jeu; j.zoomerSur(j.listeObjets().find((o) => o.id === i)); }, id);
  await p.waitForFunction((i) => { const e = window.__jeu.etat(); return e.mode === 'zoom' && e.objetZoome === i && !e.enTransition; }, id, { timeout: 60000, polling: 100 });
  await p.waitForTimeout(500);
};
const attendre = (p, f, arg, delai = 60000) => p.waitForFunction(f, arg, { timeout: delai, polling: 100 }).then(() => true, () => false);
const photo = async (p, nom) => {
  if (!captures) return;
  fs.mkdirSync(captures, { recursive: true });
  await p.waitForTimeout(400);
  await p.screenshot({ path: path.join(captures, nom + '.png') });
};
const texte = (p, selecteur) => p.textContent(selecteur);
const cache = (p, id) => p.evaluate((i) => document.getElementById(i).hidden, id);
const sons = async (p) => (await etat(p)).sons;
const pistes = (p) => p.evaluate(() => [...document.querySelectorAll('#indices-liste .piste')].map((e) => ({ titre: e.querySelector('small').textContent, solution: e.classList.contains('solution') })));
const gesteMontre = (p) => p.evaluate(() => { const g = document.getElementById('geste'); return g.hidden ? null : { geste: g.dataset.geste ?? null, texte: g.querySelector('p').textContent }; });
const gestesAppris = (p) => p.evaluate(() => { const d = JSON.parse(localStorage.getItem('escapemau-sauvegarde-v1')); return d.joueurs.find((j) => j.id === d.dernier).gestes ?? []; });
const dansLEcran = (p, ids) =>
  p.evaluate((liste) => liste.filter((id) => { const r = document.getElementById(id).getBoundingClientRect(); return !(r.width > 0 && r.top >= 0 && r.left >= 0 && r.bottom <= window.innerHeight && r.right <= window.innerWidth); }), ids);

async function ouvrir(navigateur, options, adresse = '/') {
  const contexte = await navigateur.newContext({ serviceWorkers: 'block', ...options });
  const p = await contexte.newPage();
  const erreurs = [];
  p.on('pageerror', (e) => erreurs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
  await p.goto(url + adresse);
  await p.waitForFunction(() => window.__jeu);
  return { p, erreurs, contexte };
}

async function scenarioIndices(navigateur) {
  console.log('Ordinateur (souris) : indices, sons, qualité');
  const { p, erreurs, contexte } = await ouvrir(navigateur, { viewport: { width: 1280, height: 800 } });
  await p.fill('#champ-prenom', 'Mauro');
  await p.click('#btn-creer-joueur');
  await p.click('#btn-jouer');
  await repos(p);

  // ----- Sons -----
  let s = await sons(p);
  verifier('le son est en marche dès le premier geste, avec le fond d\'ambiance', s.actif && s.enMarche && s.ambiance, JSON.stringify(s));
  await p.evaluate(() => window.__jeu.allerA('B'));
  await repos(p);
  verifier('on entend des pas en marchant', (await sons(p)).derniers.includes('pas'), JSON.stringify((await sons(p)).derniers));
  await zoomerSur(p, 'tiroir');
  const facade = await aLEcran(p, 'tiroir-bureau');
  await p.mouse.click(facade.x, facade.y);
  await attendre(p, () => window.__jeu.etat().pieces['tiroir-bureau'] === 1);
  await p.waitForTimeout(300);
  s = await sons(p);
  verifier('le tiroir glisse puis bute (deux bruits)', s.derniers.includes('tiroir') && s.derniers.lastIndexOf('declic') > s.derniers.lastIndexOf('tiroir'), JSON.stringify(s.derniers));
  const poignee = await aLEcran(p, 'poignee');
  await p.mouse.click(poignee.x, poignee.y);
  await repos(p);
  await p.click('#btn-examen');
  await attendre(p, () => window.__jeu.etat().sac.includes('poignee'));
  await repos(p);
  s = await sons(p);
  verifier('prendre un objet et le mettre dans le sac font chacun leur bruit', s.derniers.includes('prise') && s.derniers.includes('range'), JSON.stringify(s.derniers));
  await p.evaluate(() => { window.__jeu.donner('tige'); });
  await p.evaluate(() => window.__jeu.assembler('poignee', 'tige'));
  await repos(p);
  verifier('un assemblage réussi a son bruit', (await sons(p)).derniers.includes('assemble'), JSON.stringify((await sons(p)).derniers));
  await p.keyboard.press('Escape');
  await repos(p);
  await p.evaluate(() => window.__jeu.utiliserSur('manette', 'tiroir'));
  verifier('un objet qui ne va pas là fait le bruit du refus', (await sons(p)).derniers.at(-1) === 'refus', JSON.stringify((await sons(p)).derniers));

  // ----- Indices -----
  await p.evaluate(() => window.__jeu.sauterA('debut'));
  await repos(p);
  const taille = await p.evaluate(() => { const r = document.getElementById('btn-indice').getBoundingClientRect(); return Math.round(Math.min(r.width, r.height)); });
  verifier('le bouton Indice est à l\'écran et assez grand', taille >= 44 && (await dansLEcran(p, ['btn-indice', 'btn-carnet'])).length === 0, String(taille));
  await p.click('#btn-indice');
  verifier('le panneau s\'ouvre sur l\'étape en cours, sans rien montrer', !(await cache(p, 'indices')) && (await p.getAttribute('#indices', 'data-etape')) === 'lumiere' && (await pistes(p)).length === 0 && /Voir une piste$/.test(await texte(p, '#indices-suivant')), await texte(p, '#indices-suivant'));
  verifier('ouvrir le panneau ne compte aucun indice', (await etat(p)).indices === 0 && /Aucun indice/.test(await texte(p, '#indices-compte')), await texte(p, '#indices-compte'));
  await photo(p, '01-indices-ouverts');
  await p.click('#indices-suivant');
  let liste = await pistes(p);
  let e = await etat(p);
  verifier('première piste : montrée et comptée', liste.length === 1 && liste[0].titre === 'Piste 1' && e.indices === 1 && e.paliers.lumiere === 1 && e.sons.derniers.at(-1) === 'indice', JSON.stringify([liste, e.indices, e.paliers]));
  await p.click('#indices-suivant');
  liste = await pistes(p);
  verifier('deuxième piste, puis le bouton propose la solution', liste.length === 2 && (await etat(p)).indices === 2 && /Voir la solution/.test(await texte(p, '#indices-suivant')), await texte(p, '#indices-suivant'));
  await p.click('#indices-suivant');
  verifier('avant la solution, le jeu demande « Voir la solution ? » sans rien compter', !(await cache(p, 'indices-question')) && (await cache(p, 'indices-suivant')) && (await pistes(p)).length === 2 && (await etat(p)).indices === 2);
  await photo(p, '02-indices-question');
  await p.click('#indices-non');
  verifier('« Non » : la solution reste cachée', (await cache(p, 'indices-question')) && !(await cache(p, 'indices-suivant')) && (await pistes(p)).length === 2 && (await etat(p)).indices === 2);
  await p.click('#indices-suivant');
  await p.click('#indices-oui');
  liste = await pistes(p);
  verifier('« Oui » : la solution s\'affiche et compte pour un indice', liste.length === 3 && liste[2].solution && liste[2].titre === 'Solution' && (await etat(p)).indices === 3 && (await cache(p, 'indices-suivant')) && /Indices utilisés : 3/.test(await texte(p, '#indices-compte')), JSON.stringify(liste));
  await photo(p, '03-indices-solution');
  await p.keyboard.press('Escape');
  verifier('Échap referme le panneau (et pas la partie)', (await cache(p, 'indices')) && (await cache(p, 'pause')));

  // L'aide suit l'avancée dans l'énigme.
  const suite = [];
  for (const [etape, attendue] of [['lumiere', 'cadran'], ['cadran', 'engrenages'], ['mecanisme', 'manivelle'], ['cle', 'cle'], ['serrure', 'porte']]) {
    await p.evaluate((id) => window.__jeu.sauterA(id), etape);
    await p.waitForTimeout(250);
    const i = await p.evaluate(() => window.__jeu.indice());
    suite.push(i && i.etape === attendue && i.vus.length === 0 && i.total === 3 ? 'ok' : `${etape}→${i && i.etape}`);
  }
  verifier('l\'aide change avec l\'étape, et le compte des indices est gardé', suite.every((x) => x === 'ok'), JSON.stringify(suite));
  // Devant la vitrine, l'aide parle de la boîte à molettes, où qu'on en soit du reste.
  await p.evaluate(() => window.__jeu.sauterA('lumiere'));
  await p.waitForTimeout(250);
  await zoomerSur(p, 'vitrine');
  const boite = await p.evaluate(() => window.__jeu.indice());
  verifier('devant la vitrine, l\'aide parle de la boîte à molettes', boite && boite.etape === 'boite' && boite.total === 3 && boite.vus.length === 0, JSON.stringify(boite));
  await p.keyboard.press('Escape');
  await repos(p);

  // Les indices sont gardés avec la partie.
  await p.evaluate(() => window.__jeu.sauterA('manette'));
  await p.waitForTimeout(1200);
  await p.reload();
  await p.waitForFunction(() => window.__jeu);
  await p.click('#btn-jouer');
  await repos(p);
  await p.click('#btn-indice');
  e = await etat(p);
  verifier('après rechargement : indices comptés et pistes déjà vues retrouvés', e.indices === 3 && (await pistes(p)).length === 3 && e.sac.includes('manette'), JSON.stringify([e.indices, e.paliers]));
  await p.click('#indices-fermer');

  // ----- Pause : son et qualité -----
  await p.click('#btn-menu');
  await p.waitForTimeout(200);
  s = await sons(p);
  verifier('en pause, le fond d\'ambiance s\'arrête', !s.ambiance && !(await cache(p, 'pause')));
  verifier('la pause montre les réglages choisis (son : oui, qualité : auto)', (await p.getAttribute('[data-son="1"]', 'class')) === 'choisi' && (await p.getAttribute('[data-qualite="auto"]', 'class')) === 'choisi');
  await photo(p, '04-pause');
  await p.click('[data-son="0"]');
  verifier('« Son : Non » coupe le son', !(await sons(p)).actif && (await p.getAttribute('[data-son="0"]', 'class')) === 'choisi');
  await p.click('[data-qualite="basse"]');
  e = await etat(p);
  verifier('qualité basse : image moins fine, sans ombres', e.qualite === 'basse' && e.ratioPixels === 0.75 && e.ombres === false, JSON.stringify([e.qualite, e.ratioPixels, e.ombres]));
  await p.click('[data-qualite="haute"]');
  await p.click('#btn-reprendre');
  await p.waitForTimeout(7000);
  e = await etat(p);
  verifier('qualité haute : finesse entière, ombres, et elle ne bouge plus toute seule', e.qualite === 'haute' && e.ratioPixels === 1 && e.ombres === true, JSON.stringify([e.qualite, e.ratioPixels, e.ombres, e.imagesParSeconde]));
  verifier('la partie reprend avec son ambiance (son coupé : rien ne sort)', e.sons.ambiance && !e.sons.actif && e.chrono);
  await p.click('#btn-menu');
  await p.click('[data-qualite="moyenne"]');
  await p.click('#btn-reprendre');
  await p.waitForTimeout(600);
  await p.reload();
  await p.waitForFunction(() => window.__jeu);
  await p.click('#btn-jouer');
  await repos(p);
  e = await etat(p);
  verifier('les réglages sont gardés sur l\'appareil (son coupé, qualité moyenne)', !e.sons.actif && e.qualite === 'moyenne', JSON.stringify([e.sons.actif, e.qualite]));
  await p.click('#btn-menu');
  verifier('la pause les montre choisis après rechargement', (await p.getAttribute('[data-son="0"]', 'class')) === 'choisi' && (await p.getAttribute('[data-qualite="moyenne"]', 'class')) === 'choisi');
  await p.click('[data-son="1"]');
  await p.click('[data-qualite="auto"]');
  await p.waitForTimeout(400);
  s = await sons(p);
  verifier('« Son : Oui » remet le son', s.actif && s.enMarche, JSON.stringify(s));
  await p.click('#btn-reprendre');

  // ----- Fin : les indices utilisés sont affichés et gardés -----
  await p.evaluate(() => window.__jeu.sauterA('serrure'));
  await p.waitForTimeout(400);
  await zoomerSur(p, 'serrure');
  const cle = await aLEcran(p, 'cle-serrure');
  await p.mouse.click(cle.x, cle.y);
  const facile = await p.waitForSelector('#suite:not([hidden])', { timeout: 150000 }).then(() => true, () => false);
  s = await sons(p);
  verifier('la clé, la porte et la réussite s\'entendent', facile && ['serrure', 'porte', 'succes'].every((n) => s.derniers.includes(n)), JSON.stringify(s.derniers));
  verifier('pendant « Facile hein ? », la musique se tait', !s.ambiance);
  await p.click('#btn-suite');
  await attendre(p, () => window.__jeu.etat().mode === 'portes');
  verifier('devant les deux portes, la musique reprend', (await sons(p)).ambiance);
  await p.evaluate(() => window.__jeu.choisirPorte('saviese'));
  await p.waitForTimeout(200);
  verifier('la porte fermée à clé fait entendre un refus', (await sons(p)).derniers.slice(-1)[0] === 'refus', JSON.stringify((await sons(p)).derniers.slice(-3)));
  await p.evaluate(() => window.__jeu.choisirPorte('auvernier'));
  const fin = await p.waitForSelector('#fin:not([hidden])', { timeout: 20000 }).then(() => true, () => false);
  s = await sons(p);
  verifier('l\'écran de fin affiche les 3 indices utilisés', fin && (await texte(p, '#fin-indices')) === '3', await texte(p, '#fin-indices'));
  verifier('après la fin, plus d\'ambiance', !s.ambiance);
  await p.click('#btn-fin-rejouer');
  const rejoue = await p.evaluate(() => { const e = window.__jeu.etat(); return [e.mode, e.indices, e.temps < 10, e.sac.length]; });
  verifier('« Rejouer », sur l\'écran de fin, repart de zéro', JSON.stringify(rejoue) === '["piece",0,true,0]' && !(await p.isVisible('#fin')), JSON.stringify(rejoue));
  await p.waitForTimeout(800);
  await p.keyboard.press('Escape');
  await p.click('#btn-accueil');
  await p.click('#btn-niveaux');
  verifier('l\'écran des niveaux garde « 3 indices »', /3 indices/.test(await texte(p, '#liste-niveaux')), await texte(p, '#liste-niveaux'));
  verifier('aucune erreur JavaScript (indices, sons, qualité)', erreurs.length === 0, JSON.stringify(erreurs));
  await contexte.close();
}

async function scenarioGestes(navigateur) {
  console.log('Apprentissage des gestes (souris)');
  const { p, erreurs, contexte } = await ouvrir(navigateur, { viewport: { width: 1280, height: 800 } });
  await p.fill('#champ-prenom', 'Lina');
  await p.click('#btn-creer-joueur');
  await p.click('#btn-jouer');
  const montre = (geste) => attendre(p, (g) => { const z = document.getElementById('geste'); return !z.hidden && z.dataset.geste === g && !z.classList.contains('fait'); }, geste, 20000);
  const efface = () => attendre(p, () => document.getElementById('geste').hidden, null, 8000);

  verifier('la première leçon arrive toute seule : regarder autour de soi', await montre('regarder'), JSON.stringify(await gesteMontre(p)));
  verifier('à la souris, la phrase parle de cliquer', /Clique et fais glisser/.test((await gesteMontre(p))?.texte ?? ''), JSON.stringify(await gesteMontre(p)));
  await photo(p, '05-geste-regarder');
  // On regarde autour de soi : la leçon s'efface et la suivante vient.
  await p.mouse.move(700, 300);
  await p.mouse.down();
  await p.mouse.move(420, 320, { steps: 8 });
  await p.mouse.up();
  verifier('regarder en glissant : la leçon s\'efface', (await efface()) && (await gestesAppris(p)).includes('regarder'), JSON.stringify(await gestesAppris(p)));
  verifier('puis vient la leçon pour se déplacer', await montre('marcher'), JSON.stringify(await gesteMontre(p)));
  await photo(p, '06-geste-marcher');
  await p.evaluate(() => window.__jeu.allerA('B'));
  await repos(p);
  verifier('se déplacer : appris', (await gestesAppris(p)).includes('marcher'));
  verifier('devant un objet : la leçon du double clic', (await montre('zoomer')) && /double clic/.test((await gesteMontre(p))?.texte ?? ''), JSON.stringify(await gesteMontre(p)));
  await photo(p, '07-geste-zoomer');
  await zoomerSur(p, 'tiroir');
  verifier('en vue rapprochée : tourner autour et s\'approcher', (await gestesAppris(p)).includes('zoomer') && (await montre('approcher')) && /molette/.test((await gesteMontre(p))?.texte ?? ''), JSON.stringify(await gesteMontre(p)));
  await photo(p, '08-geste-approcher');
  await p.mouse.move(640, 400);
  await p.mouse.wheel(0, -240);
  verifier('la molette : appris', await attendre(p, () => { const d = JSON.parse(localStorage.getItem('escapemau-sauvegarde-v1')); return d.joueurs[0].gestes?.includes('approcher'); }, null, 8000));
  verifier('puis comment ressortir', (await montre('retour')) && /Échap/.test((await gesteMontre(p))?.texte ?? ''), JSON.stringify(await gesteMontre(p)));
  await p.keyboard.press('Escape');
  await repos(p);
  const appris = await gestesAppris(p);
  verifier('les cinq gestes sont retenus pour ce joueur', ['regarder', 'marcher', 'zoomer', 'approcher', 'retour'].every((g) => appris.includes(g)), JSON.stringify(appris));
  // Une leçon ne revient pas pour un joueur qui la connaît.
  await p.evaluate(() => window.__jeu.recommencer());
  await p.waitForTimeout(5000);
  verifier('plus aucune leçon pour un joueur qui connaît les gestes', (await gesteMontre(p)) === null, JSON.stringify(await gesteMontre(p)));
  verifier('aucune erreur JavaScript (gestes à la souris)', erreurs.length === 0, JSON.stringify(erreurs));
  await contexte.close();
}

async function scenarioDoigt(navigateur) {
  console.log('Tablette puis téléphone (doigt)');
  const { p, erreurs, contexte } = await ouvrir(navigateur, { viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true });
  await p.fill('#champ-prenom', 'Mauro');
  await p.tap('#btn-creer-joueur');
  await p.tap('#btn-jouer');
  const vu = await attendre(p, () => { const z = document.getElementById('geste'); return !z.hidden && z.dataset.geste === 'regarder'; }, null, 20000);
  verifier('au doigt, la leçon parle du doigt', vu && /ton doigt/.test((await gesteMontre(p))?.texte ?? ''), JSON.stringify(await gesteMontre(p)));
  await photo(p, '09-tablette-geste');
  await p.tap('#btn-indice');
  verifier('tablette : le panneau des indices s\'ouvre du doigt et cache la leçon', !(await cache(p, 'indices')) && (await attendre(p, () => document.getElementById('geste').hidden, null, 5000)));
  await p.tap('#indices-suivant');
  verifier('tablette : une piste demandée du doigt', (await pistes(p)).length === 1 && (await etat(p)).indices === 1);
  await p.tap('#indices-fermer');
  await p.tap('#btn-menu');
  await p.tap('[data-son="0"]');
  verifier('tablette : le son se coupe du doigt', !(await sons(p)).actif);
  await p.tap('[data-son="1"]');
  await p.tap('#btn-reprendre');
  verifier('aucune erreur JavaScript (tablette)', erreurs.length === 0, JSON.stringify(erreurs));
  await contexte.close();

  const t = await ouvrir(navigateur, { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  await t.p.fill('#champ-prenom', 'Mauro');
  await t.p.tap('#btn-creer-joueur');
  await t.p.tap('#btn-jouer');
  await repos(t.p);
  const tailles = await t.p.evaluate(() => ['btn-indice', 'btn-carnet', 'btn-sac'].map((id) => { const r = document.getElementById(id).getBoundingClientRect(); return Math.round(Math.min(r.width, r.height)); }));
  const boutons = await t.p.evaluate(() => ['btn-indice', 'btn-carnet'].map((id) => document.getElementById(id).getBoundingClientRect()).map((r) => [r.left, r.right]));
  verifier('téléphone : indice, carnet et sac font au moins 44 px et ne se chevauchent pas', tailles.every((n) => n >= 44) && boutons[0][1] <= boutons[1][0], JSON.stringify([tailles, boutons]));
  await attendre(t.p, () => !document.getElementById('geste').hidden, null, 20000);
  const cadre = await t.p.evaluate(() => { const r = document.getElementById('geste').getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), Math.round(r.top), Math.round(r.bottom)]; });
  verifier('téléphone : la leçon tient dans l\'écran, en haut', cadre[0] >= 0 && cadre[1] <= 844 && cadre[2] >= 0 && cadre[3] < 160, JSON.stringify(cadre));
  await photo(t.p, '10-telephone-geste');
  await t.p.tap('#btn-menu');
  await t.p.waitForTimeout(200);
  const hors = await dansLEcran(t.p, ['btn-reprendre', 'choix-son', 'choix-qualite', 'btn-recommencer', 'btn-accueil']);
  verifier('téléphone : toute la pause tient dans l\'écran, réglages compris', hors.length === 0, JSON.stringify(hors));
  await photo(t.p, '11-telephone-pause');
  await t.p.tap('#btn-reprendre');
  await t.p.tap('#btn-indice');
  await t.p.tap('#indices-suivant');
  await t.p.tap('#indices-suivant');
  await t.p.tap('#indices-suivant');
  await t.p.waitForTimeout(300);
  verifier('téléphone : la question « Voir la solution ? » et ses deux boutons sont visibles', (await dansLEcran(t.p, ['indices-oui', 'indices-non'])).length === 0, JSON.stringify(await dansLEcran(t.p, ['indices-oui', 'indices-non'])));
  await photo(t.p, '12-telephone-question');
  await t.p.tap('#indices-oui');
  verifier('téléphone : la solution s\'affiche', (await pistes(t.p)).length === 3 && (await etat(t.p)).indices === 3);
  verifier('aucune erreur JavaScript (téléphone)', t.erreurs.length === 0, JSON.stringify(t.erreurs));
  await t.contexte.close();
}

(async () => {
  if (!url) await lancerServeur();
  const navigateur = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  try {
    await scenarioIndices(navigateur);
    await scenarioGestes(navigateur);
    await scenarioDoigt(navigateur);
  } finally {
    await navigateur.close();
    if (serveur) serveur.kill();
  }
  console.log(`\n${total - echecs} vérifications réussies sur ${total}`);
  process.exit(echecs ? 1 : 0);
})().catch((e) => {
  console.error(e);
  if (serveur) serveur.kill();
  process.exit(1);
});
