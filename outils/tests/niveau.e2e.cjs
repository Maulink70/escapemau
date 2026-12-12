// Test de bout en bout de la livraison 3 : le niveau 1 joué du début à la fin
// (symboles notés dans le carnet, cadran, tiroir du coffret, vitrine et boîte à molettes, engrenages,
// manivelle, clé, porte, scène de fin), sauvegarde et reprise, plusieurs joueurs,
// écran des niveaux, étapes du menu de test, tablette et téléphone.
// Usage : npm run build && npm test
//         node outils/tests/niveau.e2e.cjs http://localhost:4173 [dossier de captures]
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
const message = (p) => p.evaluate(() => { const m = document.getElementById('message'); return m.classList.contains('visible') ? m.textContent : ''; });
const zoomerSur = async (p, id) => {
  await p.evaluate((i) => { const j = window.__jeu; j.zoomerSur(j.listeObjets().find((o) => o.id === i)); }, id);
  await p.waitForFunction((i) => { const e = window.__jeu.etat(); return e.mode === 'zoom' && e.objetZoome === i && !e.enTransition; }, id, { timeout: 60000, polling: 100 });
  await p.waitForTimeout(500);
};
const attendre = (p, f, arg, delai = 60000) => p.waitForFunction(f, arg, { timeout: delai, polling: 100 }).then(() => true, () => false);
const photo = async (p, nom) => {
  if (!captures) return;
  fs.mkdirSync(captures, { recursive: true });
  await p.waitForTimeout(500);
  await p.screenshot({ path: path.join(captures, nom + '.png') });
};
const texte = (p, selecteur) => p.textContent(selecteur);
const loin = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const dansLEcran = (p, ids) =>
  p.evaluate((liste) => liste.filter((id) => { const r = document.getElementById(id).getBoundingClientRect(); return !(r.width > 0 && r.top >= 0 && r.left >= 0 && r.bottom <= window.innerHeight && r.right <= window.innerWidth); }), ids);

/** Sort de la vue rapprochée (ou repose l'objet tenu) jusqu'à se retrouver dans la pièce. */
async function sortir(p) {
  await repos(p);
  for (let i = 0; i < 4 && (await etat(p)).mode === 'zoom'; i++) {
    await p.keyboard.press('Escape');
    await repos(p);
  }
}

/** Va se placer à un endroit du sol, puis regarde le coffret de près depuis ce côté. */
async function coffretVuDe(p, x, z) {
  await sortir(p);
  await p.evaluate(([a, b]) => window.__jeu.allerAuPoint(a, b), [x, z]);
  await repos(p);
  await zoomerSur(p, 'coffret');
}

/** Un appui sur une pièce qu'on peut prendre, puis « Mettre dans le sac ». */
async function ramasser(p, idPiece, article = idPiece) {
  const pos = await aLEcran(p, idPiece);
  await p.mouse.click(pos.x, pos.y);
  await repos(p);
  const tenu = (await etat(p)).examen === article;
  if (!tenu) return false;
  await p.click('#btn-examen');
  const ok = await attendre(p, (a) => window.__jeu.etat().sac.includes(a) && !window.__jeu.etat().examen, article);
  await repos(p);
  return ok;
}

/** Ouvre le sac (la rangée de carrés) s'il ne l'est pas déjà. */
async function ouvrirSac(p) {
  if (!(await etat(p)).sacOuvert) await p.click('#btn-sac');
  await p.waitForTimeout(300);
}

/**
 * Sort un objet du sac d'un appui sur son carré (il vient devant les yeux),
 * l'attrape et le lâche à cet endroit de l'écran.
 */
async function porter(p, article, x, y) {
  await ouvrirSac(p);
  await p.click(`.case[data-article="${article}"]`);
  await attendre(p, (a) => { const e = window.__jeu.etat(); return e.montre === a && !e.examenOccupe; }, article);
  await p.waitForTimeout(250);
  const v = p.viewportSize();
  await p.mouse.move(v.width / 2, v.height / 2);
  await p.mouse.down();
  await p.mouse.move(v.width / 2 + 20, v.height / 2 - 14, { steps: 3 });
  const porte = (await etat(p)).porte === article;
  await p.mouse.move(x, y, { steps: 6 });
  await p.waitForTimeout(150);
  await p.mouse.up();
  await p.waitForTimeout(400);
  return porte;
}

/** Point du cadran du coffret, sur l'anneau voulu (1 = extérieur), à gauche du centre. */
const pointAnneau = (n) => [[-0.078, 0.8814, 0.196], [-0.052, 0.8814, 0.204], [-0.025, 0.8814, 0.212]][n - 1];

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

async function scenarioNiveau(navigateur) {
  console.log('Ordinateur (souris) : le niveau 1 du début à la fin');
  const { p, erreurs, contexte } = await ouvrir(navigateur, { viewport: { width: 1280, height: 720 } });

  // Qui joue ?
  verifier('premier lancement : « Qui joue ? » demande un prénom', (await p.isVisible('#joueurs')) && !(await p.isVisible('#accueil')) && (await texte(p, '#btn-creer-joueur')) === "C'est parti");
  await p.click('#btn-creer-joueur');
  verifier('sans prénom, on ne passe pas', (await p.isVisible('#joueurs')) && !(await p.isVisible('#accueil')));
  await p.fill('#champ-prenom', 'Mauro');
  await p.click('#btn-creer-joueur');
  verifier("l'accueil salue le joueur et propose « Jouer »", (await p.isVisible('#accueil')) && (await texte(p, '#accueil-joueur')) === 'Mauro' && (await texte(p, '#btn-jouer')) === 'Jouer' && /Niveau 1/.test(await texte(p, '#accueil-niveau')));
  await photo(p, '01-accueil');
  await p.click('#btn-jouer');
  await repos(p);
  let e = await etat(p);
  verifier('la partie démarre : chronomètre affiché, carnet vide', (await p.isVisible('#chrono')) && /^\d+:\d\d$/.test(await texte(p, '#chrono')) && e.carnet.length === 0 && e.chrono === true, JSON.stringify(e.carnet));
  await p.click('#btn-carnet');
  verifier('le carnet ouvert dit qu\'il est encore vide', (await p.isVisible('#carnet')) && (await p.isVisible('#carnet-vide')));
  await p.click('#carnet-fermer');

  // Bureau : la poignée du tiroir, la lune au fond de la tasse
  await zoomerSur(p, 'tiroir');
  let pos = await aLEcran(p, 'tiroir-bureau');
  await p.mouse.click(pos.x, pos.y);
  await attendre(p, () => window.__jeu.etat().pieces['tiroir-bureau'] === 1);
  await p.waitForTimeout(300);
  verifier('la poignée du tiroir va dans le sac', await ramasser(p, 'poignee'));
  await sortir(p);
  await zoomerSur(p, 'tasse');
  pos = await aLEcran(p, 'tasse-en-main');
  await p.mouse.click(pos.x, pos.y);
  await repos(p);
  for (let i = 0; i < 4 && !(await etat(p)).carnet.includes('lune'); i++) {
    await p.mouse.move(640, 300); await p.mouse.down(); await p.mouse.move(640, 420, { steps: 6 }); await p.mouse.up();
    await p.waitForTimeout(500);
  }
  verifier('pencher la tasse montre la lune : elle est notée dans le carnet', (await etat(p)).carnet.includes('lune'), JSON.stringify((await etat(p)).carnet));
  verifier('une bulle annonce la note', /Noté dans le carnet/.test(await texte(p, '#carnet-bulle')), await texte(p, '#carnet-bulle'));
  await sortir(p);

  // Étagère : la tige, l'étoile de la peluche ; le tableau : l'œil
  await zoomerSur(p, 'tige');
  verifier('la tige va dans le sac', await ramasser(p, 'tige'));
  await sortir(p);
  await zoomerSur(p, 'peluche');
  verifier("regarder la peluche de près note l'étoile", (await etat(p)).carnet.includes('etoile'));
  await sortir(p);
  await zoomerSur(p, 'tableau');
  verifier("regarder le tableau de près note l'œil", (await etat(p)).carnet.includes('oeil'));
  await sortir(p);

  // La manette, l'interrupteur, la lumière
  await p.click('#btn-sac');
  await p.waitForTimeout(300);
  let a = await p.locator('.case[data-article="tige"]').boundingBox();
  let b = await p.locator('.case[data-article="poignee"]').boundingBox();
  await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await p.mouse.down();
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 }); await p.mouse.up();
  await p.waitForTimeout(300);
  verifier("la manette assemblée vient devant les yeux, sac refermé", (await etat(p)).montre === 'manette' && !(await etat(p)).sacOuvert, JSON.stringify(await etat(p).then((x) => [x.montre, x.sacOuvert, x.sac])));
  await repos(p);
  await p.click('#btn-examen');
  await repos(p);
  await zoomerSur(p, 'interrupteur');
  pos = await aLEcran(p, 'interrupteur');
  verifier("la manette sortie du sac s'attrape et se porte jusqu'à l'interrupteur", await porter(p, 'manette', pos.x, pos.y));
  pos = await aLEcran(p, 'manette-interrupteur');
  await p.mouse.click(pos.x, pos.y);
  verifier('la manette posée et basculée allume le spot', await attendre(p, () => window.__jeu.etat().lumiere === true));
  await p.waitForTimeout(1200);

  // Le coffret : tiroir verrouillé, manivelle folle, puis le cadran
  await coffretVuDe(p, 1.2, 0);
  pos = await aLEcran(p, 'tiroir-coffret');
  await p.mouse.click(pos.x, pos.y);
  await p.waitForTimeout(400);
  verifier('avant le cadran, le petit tiroir du coffret est verrouillé', /verrouillé/.test(await message(p)) && (await etat(p)).pieces['tiroir-coffret'] === 0, await message(p));
  await coffretVuDe(p, -1.2, 0);
  pos = await aLEcran(p, 'manivelle');
  await p.mouse.click(pos.x, pos.y);
  await p.waitForTimeout(400);
  verifier('sans les roues, la manivelle tourne dans le vide', /dans le vide/.test(await message(p)) && (await etat(p)).propre.couvercle === 0, await message(p));
  await coffretVuDe(p, 0, 1.1);
  e = await etat(p);
  verifier('le cadran est noté dans le carnet (quatre notes)', e.carnet.length === 4 && e.carnet.includes('cadran'), JSON.stringify(e.carnet));
  await photo(p, '02-cadran');
  for (const [anneau, crans] of [[1, 2], [2, 4], [3, 3]]) {
    for (let i = 1; i <= crans; i++) {
      pos = await aLEcran(p, pointAnneau(anneau));
      await p.mouse.click(pos.x, pos.y);
      await attendre(p, ([n, c]) => window.__jeu.etat().pieces['anneau-' + n] === c, [anneau, i], 15000);
      await p.waitForTimeout(350);
    }
  }
  e = await etat(p);
  verifier('lune, étoile, œil sous le repère : le cadran se déverrouille', e.propre.cadran === true && /Clic|petit tiroir/.test(await message(p)), JSON.stringify(e.pieces) + ' ' + (await message(p)));
  verifier('le cadran réglé, le petit tiroir du coffret s\'ouvre tout seul', (await attendre(p, () => window.__jeu.etat().pieces['tiroir-coffret'] === 1, null, 15000)) && (await etat(p)).sons.derniers.includes('tiroir'), JSON.stringify((await etat(p)).pieces));
  await photo(p, '02b-tiroir-ouvert-tout-seul');
  pos = await aLEcran(p, pointAnneau(1));
  await p.mouse.click(pos.x, pos.y);
  await p.waitForTimeout(600);
  verifier('une fois le cadran résolu, les anneaux ne tournent plus', (await etat(p)).pieces['anneau-1'] === 2);

  // Côté droit : le tiroir déjà ouvert et le petit engrenage
  await coffretVuDe(p, 1.2, 0);
  verifier('vu de côté, le petit tiroir est resté ouvert', (await etat(p)).pieces['tiroir-coffret'] === 1);
  await p.waitForTimeout(400);
  pos = await aLEcran(p, 'petit-engrenage');
  verifier('le petit engrenage est bien à l\'image', pos.devant && pos.x > 100 && pos.x < 1180 && pos.y > 80 && pos.y < 640, JSON.stringify(pos));
  await photo(p, '03-tiroir-du-coffret');
  verifier('le petit engrenage va dans le sac', await ramasser(p, 'petit-engrenage'));

  // La vitrine : le loquet, puis la boîte à molettes qui cache le grand engrenage
  await sortir(p);
  await zoomerSur(p, 'vitrine');
  pos = await aLEcran(p, 'boite');
  await p.mouse.click(pos.x, pos.y);
  await p.waitForTimeout(400);
  e = await etat(p);
  verifier('vitrine fermée : on ne touche pas la boîte à travers la vitre', e.objetZoome === 'vitrine' && e.examen === null && /loquet/.test(await message(p)), await message(p));
  pos = await aLEcran(p, 'loquet');
  await p.mouse.click(pos.x, pos.y);
  verifier('le loquet soulevé ouvre la porte vitrée', await attendre(p, () => window.__jeu.etat().propre.vitrine === true));
  await p.waitForTimeout(1800);
  await photo(p, '04-vitrine-ouverte');
  verifier("la vitrine ouverte : pas d'engrenage en vue, la boîte est fermée", (await etat(p)).propre.boite === false && !(await etat(p)).proches.includes('grand-engrenage'), JSON.stringify((await etat(p)).proches));
  pos = await aLEcran(p, 'boite');
  await p.mouse.click(pos.x, pos.y);
  verifier('un appui sur la boîte la montre de près', await attendre(p, () => { const x = window.__jeu.etat(); return x.mode === 'zoom' && x.objetZoome === 'boite' && !x.enTransition; }));
  await p.waitForTimeout(500);
  verifier('la boîte et ses trois dessins se notent dans le carnet', (await etat(p)).carnet.includes('boite'), JSON.stringify((await etat(p)).carnet));
  await photo(p, '04b-boite');
  // Quatre bougies, trois cristaux, deux bocaux dans la pièce : quatre, trois et deux points
  for (const [n, appuis] of [[1, 3], [2, 2], [3, 1]]) {
    for (let i = 1; i <= appuis; i++) {
      pos = await aLEcran(p, `molette-${n}`);
      await p.mouse.click(pos.x, pos.y);
      await attendre(p, ([id, cran]) => window.__jeu.etat().pieces[id] === cran, [`molette-${n}`, i], 15000);
      await p.waitForTimeout(300);
    }
    if (n === 2) verifier('tant que les trois molettes ne sont pas réglées, la boîte reste fermée', (await etat(p)).propre.boite === false, JSON.stringify((await etat(p)).pieces));
  }
  verifier('quatre, trois et deux points : le couvercle de la boîte se soulève', (await attendre(p, () => window.__jeu.etat().propre.boite === true)) && /couvercle de la boîte|grand engrenage/.test(await message(p)), await message(p));
  await p.waitForTimeout(1400);
  await photo(p, '04c-boite-ouverte');
  verifier('le grand engrenage, sorti de la boîte, va dans le sac', await ramasser(p, 'grand-engrenage'));
  await sortir(p);
  verifier('Retour ramène de la boîte à la vitrine, puis dans la pièce', (await etat(p)).mode === 'piece');

  // Sauvegarde : on recharge la page, la partie reprend où elle en était
  e = await etat(p);
  const avant = { position: e.position, temps: e.temps };
  await p.waitForTimeout(1200);
  await p.reload();
  await p.waitForFunction(() => window.__jeu);
  verifier('après rechargement : accueil direct, « Continuer » avec le temps', (await p.isVisible('#accueil')) && /^Continuer \(\d+:\d\d\)$/.test(await texte(p, '#btn-jouer')), await texte(p, '#btn-jouer'));
  await p.click('#btn-jouer');
  await repos(p);
  e = await etat(p);
  verifier('la partie reprend : sac, cadran, lumière, carnet et tiroirs comme avant',
    e.sac.slice().sort().join() === 'grand-engrenage,petit-engrenage' && e.propre.cadran && e.propre.vitrine && e.propre.boite && e.pieces['molette-1'] === 3 && e.propre.manette && e.lumiere && e.carnet.length === 5 && e.pieces['tiroir-coffret'] === 1 && e.pieces['anneau-2'] === 4,
    JSON.stringify([e.sac, e.propre, e.lumiere, e.carnet, e.pieces]));
  verifier('on reprend au même endroit, avec le temps déjà passé', loin(e.position, avant.position) < 0.1 && e.temps >= avant.temps - 1 && e.temps < avant.temps + 15, JSON.stringify([e.position, avant, e.temps]));

  // Les engrenages : refusés de face, posés à l'arrière
  await coffretVuDe(p, 0, 1.1);
  pos = await aLEcran(p, pointAnneau(1));
  await porter(p, 'petit-engrenage', pos.x, pos.y - 90);
  e = await etat(p);
  verifier('de face, rien ne reçoit un engrenage : « fais-en le tour », et il retourne dans le sac', /Fais-en le tour/.test(await message(p)) && e.propre.petit === false && e.sac.includes('petit-engrenage') && e.porte === null, (await message(p)) + JSON.stringify(e.sac));
  await repos(p);
  await coffretVuDe(p, 0, -1.2);
  pos = await aLEcran(p, 'coffret');
  await porter(p, 'petit-engrenage', pos.x, pos.y);
  verifier('à l\'arrière, le petit engrenage se pose sur son axe', (await etat(p)).propre.petit === true && !(await etat(p)).sac.includes('petit-engrenage'), await message(p));
  // le grand : son carré glissé du sac jusqu'au coffret
  await ouvrirSac(p);
  a = await p.locator('.case[data-article="grand-engrenage"]').boundingBox();
  await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await p.mouse.down(); await p.mouse.move(700, 300, { steps: 6 });
  pos = await aLEcran(p, 'coffret');
  await p.mouse.move(pos.x, pos.y, { steps: 4 }); await p.mouse.up();
  await p.waitForTimeout(400);
  e = await etat(p);
  verifier('le grand engrenage glissé depuis le sac se pose aussi', e.propre.grand === true && e.sac.length === 0, (await message(p)) + JSON.stringify(e.sac));
  await photo(p, '05-engrenages');

  // La manivelle lève le couvercle, la clé apparaît
  await coffretVuDe(p, -1.2, 0);
  for (let i = 0; i < 9 && (await etat(p)).propre.couvercle < 1; i++) {
    const c0 = (await etat(p)).propre.couvercle;
    pos = await aLEcran(p, 'manivelle');
    await p.mouse.click(pos.x, pos.y);
    await attendre(p, (c) => window.__jeu.etat().propre.couvercle > c, c0, 15000);
    await p.waitForTimeout(350);
  }
  e = await etat(p);
  verifier('la manivelle tournée lève le couvercle', e.propre.couvercle === 1 && /clé/.test(await message(p)), JSON.stringify(e.propre) + (await message(p)));
  await p.waitForTimeout(600);
  await photo(p, '06-couvercle-leve');
  let cle = await ramasser(p, 'cle');
  if (!cle) { await coffretVuDe(p, 0, 1.1); cle = await ramasser(p, 'cle'); }
  verifier('la clé va dans le sac', cle && (await etat(p)).propre.cle === false);

  // La porte du fond
  await sortir(p);
  await zoomerSur(p, 'serrure');
  pos = await aLEcran(p, 'serrure');
  await porter(p, 'cle', pos.x, pos.y);
  await p.waitForTimeout(200);
  verifier('la clé entre dans la serrure', (await etat(p)).propre.cle === true && (await etat(p)).sac.length === 0, await message(p));
  await photo(p, '07-serrure');
  pos = await aLEcran(p, 'cle-serrure');
  await p.mouse.click(pos.x, pos.y);
  verifier('tourner la clé lance la scène de fin', await attendre(p, () => window.__jeu.etat().mode === 'fin'));
  verifier('pendant la scène, plus de boutons à l\'écran', !(await p.isVisible('#btn-sac')) && !(await p.isVisible('#btn-carnet')));
  // Après la porte : une phrase, « Suite », puis deux portes
  const suite = await p.waitForSelector('#suite:not([hidden])', { timeout: 150000 }).then(() => true, () => false);
  verifier('après la porte : « Facile hein ? Maintenant les choses sérieuses… » et un bouton « Suite »', suite && /^Facile hein \? Maintenant les choses sérieuses…$/.test(await texte(p, '#suite-texte')) && (await texte(p, '#btn-suite')).trim() === 'Suite' && !(await p.isVisible('#fin')), await texte(p, '#suite-texte'));
  await photo(p, '08-facile');
  await p.click('#btn-suite');
  verifier('« Suite » place le joueur devant deux portes', (await attendre(p, () => window.__jeu.etat().mode === 'portes')) && !(await p.isVisible('#suite')) && /Deux portes/.test(await message(p)), await message(p));
  await p.waitForTimeout(700);
  const portes = await p.evaluate(() => { const j = window.__jeu; return [j.aLEcran([-0.42, 1.2, -4.9]), j.aLEcran([0.42, 1.2, -4.9])]; });
  verifier("les deux portes sont à l'écran, côte à côte", portes[0].devant && portes[1].devant && portes[0].x < portes[1].x - 150, JSON.stringify(portes));
  await photo(p, '08b-portes');
  await p.mouse.click(portes[1].x, portes[1].y);
  await p.waitForTimeout(400);
  verifier('la porte « Savièse » est fermée à clé', /Savièse » est fermée à clé/.test(await message(p)) && (await etat(p)).mode === 'portes' && !(await p.isVisible('#fin')), await message(p));
  const formes = await p.evaluate(() => window.__jeu.niveau.suite.portes.map((x) => x.objet.children.length));
  verifier('« Savièse » est une porte comme « Auvernier » : ni barre ni cadenas', formes.length === 2 && formes[0] === formes[1], JSON.stringify(formes));
  await p.mouse.click(portes[0].x, portes[0].y);
  const fin = await p.waitForSelector('#fin:not([hidden])', { timeout: 20000 }).then(() => true, () => false);
  verifier("la porte « Auvernier » mène à l'écran de fin", fin);
  verifier('il donne le temps, les indices et annonce le niveau 2 derrière la porte « Auvernier »', /^\d+:\d\d$/.test(await texte(p, '#fin-temps')) && (await texte(p, '#fin-indices')) === '0' && /Auvernier » mène au niveau 2/.test(await texte(p, '#fin-suite')), await texte(p, '#fin-suite'));
  const boutons = await p.evaluate(() => [...document.querySelectorAll('#fin button')].map((b) => b.textContent.trim()));
  verifier("l'écran de fin n'a que deux boutons : « Suite » et « Rejouer »", JSON.stringify(boutons) === '["Suite","Rejouer"]', JSON.stringify(boutons));
  await photo(p, '08c-fin');

  // « Suite » : l'entrée du niveau 2 se joue, puis « arrive bientôt »
  await p.click('#btn-fin-suite');
  verifier("« Suite » lance l'entrée du niveau 2", (await attendre(p, () => window.__jeu.etat().mode === 'entree')) && !(await p.isVisible('#fin')) && !(await p.isVisible('#hud')));
  verifier("pendant l'entrée, la musique joue", (await etat(p)).sons.ambiance);
  await attendre(p, () => window.__jeu.etat().entree.t >= 2.6, null, 60000);
  await photo(p, '08d-entree-porte');
  const camAvant = (await etat(p)).camera;
  await p.mouse.click(640, 360);
  await p.mouse.wheel(0, 400);
  await attendre(p, () => window.__jeu.etat().entree.t >= 6.4, null, 60000);
  await photo(p, '08e-entree-salle');
  e = await etat(p);
  verifier("la caméra passe la porte toute seule, quoi qu'on touche", e.mode === 'entree' && e.camera[2] < camAvant[2] - 2 && Math.abs(e.camera[0]) < 0.01, JSON.stringify([camAvant, e.camera]));
  await attendre(p, () => window.__jeu.etat().entree.t >= 8.6, null, 60000);
  await photo(p, '08f-entree-voute');
  const bientot = await p.waitForSelector('#bientot:not([hidden])', { timeout: 60000 }).then(() => true, () => false);
  e = await etat(p);
  verifier("à la fin de l'entrée : « Le niveau 2 arrive bientôt. »", bientot && /^Le niveau 2 arrive bientôt\.$/.test(await texte(p, '#bientot h2')) && e.entree.finie && e.mode === 'entree', await texte(p, '#bientot h2'));
  verifier("l'entrée fait entendre la porte et des pas", e.sons.derniers.includes('porte') && e.sons.derniers.filter((n) => n === 'pas').length >= 6, JSON.stringify(e.sons.derniers.slice(-14)));
  await p.waitForTimeout(1100);
  await photo(p, '08g-bientot');
  await p.click('#btn-bientot-accueil');
  e = await etat(p);
  verifier("« Retour à l'accueil » : la salle est rangée, la pièce du niveau 1 revient derrière le menu", (await p.isVisible('#accueil')) && e.mode === 'piece' && e.entree === null && !e.sons.ambiance, JSON.stringify([e.mode, e.entree]));

  // Écran des niveaux, rejouer
  await p.click('#btn-niveaux');
  const detail = await texte(p, '[data-niveau="1"] small');
  verifier('les niveaux : le 1 est terminé avec son meilleur temps', (await p.isVisible('#niveaux')) && /^Terminé · meilleur temps \d+:\d\d · 0 indice$/.test(detail), detail);
  verifier('le niveau 2 est débloqué', !(await p.locator('[data-niveau="2"]').evaluate((n) => n.classList.contains('ferme'))) && /Débloqué/.test(await texte(p, '[data-niveau="2"] small')));
  await photo(p, '09-niveaux');
  await p.click('#btn-niveaux-retour');
  verifier("à l'accueil, le bouton propose « Rejouer »", (await p.isVisible('#accueil')) && (await texte(p, '#btn-jouer')) === 'Rejouer');
  await p.click('#btn-jouer');
  await repos(p);
  e = await etat(p);
  verifier('rejouer repart de zéro', e.sac.length === 0 && !e.lumiere && !e.propre.cadran && e.carnet.length === 0 && e.temps < 10 && e.mode === 'piece' && e.lieu === 'A', JSON.stringify([e.sac, e.propre, e.temps, e.mode, e.lieu]));
  await p.keyboard.press('Escape');
  verifier('la pause affiche le temps de jeu', (await p.isVisible('#pause')) && /Temps de jeu : \d+:\d\d/.test(await texte(p, '#pause-temps')));
  await p.click('#btn-recommencer');
  verifier('« Recommencer le niveau » demande confirmation', /Appuie encore/.test(await texte(p, '#btn-recommencer')) && (await p.isVisible('#pause')));
  await p.click('#btn-accueil');
  verifier("retour à l'accueil : la nouvelle partie est gardée", (await p.isVisible('#accueil')) && /^Continuer/.test(await texte(p, '#btn-jouer')), await texte(p, '#btn-jouer'));
  await p.click('#btn-niveaux');
  verifier('le meilleur temps reste acquis pendant la nouvelle partie', /^Terminé · meilleur temps .* nouvelle partie en cours/.test(await texte(p, '[data-niveau="1"] small')), await texte(p, '[data-niveau="1"] small'));
  await p.click('#btn-niveaux-retour');

  // Un second joueur a sa propre progression
  await p.click('#btn-changer-joueur');
  verifier('« Qui joue ? » liste Mauro et son avancée', (await p.isVisible('#joueurs')) && (await p.locator('.joueur').count()) === 1 && /Niveau 1 terminé/.test(await texte(p, '.joueur-nom[data-joueur="Mauro"]')));
  await p.fill('#champ-prenom', 'Léa');
  await p.click('#btn-creer-joueur');
  verifier('Léa commence une partie neuve', (await texte(p, '#accueil-joueur')) === 'Léa' && (await texte(p, '#btn-jouer')) === 'Jouer');
  await p.click('#btn-niveaux');
  verifier('pour Léa, le niveau 2 est sous cadenas', (await p.locator('[data-niveau="2"]').evaluate((n) => n.classList.contains('ferme'))) && /Pas encore commencé/.test(await texte(p, '[data-niveau="1"] small')));
  await p.click('#btn-niveaux-retour');
  await p.click('#btn-changer-joueur');
  await p.click('.joueur-nom[data-joueur="Mauro"]');
  verifier('Mauro retrouve sa partie', (await texte(p, '#accueil-joueur')) === 'Mauro' && /^Continuer/.test(await texte(p, '#btn-jouer')));
  await p.click('#btn-changer-joueur');
  const suppr = p.locator('.joueur', { hasText: 'Léa' }).locator('.joueur-suppr');
  await suppr.click();
  verifier('supprimer un joueur demande confirmation', (await p.locator('.joueur').count()) === 2 && /Supprimer \?/.test(await suppr.textContent()));
  await suppr.click();
  verifier('au second appui, le joueur est supprimé', (await p.locator('.joueur').count()) === 1);
  verifier('aucune erreur JavaScript', erreurs.length === 0, JSON.stringify(erreurs));
  await contexte.close();
}

async function scenarioEtapes(navigateur) {
  console.log('Menu de test : sauter à une étape');
  const { p, erreurs, contexte } = await ouvrir(navigateur, { viewport: { width: 1280, height: 720 } }, '/?test');
  await p.fill('#champ-prenom', 'Test');
  await p.click('#btn-creer-joueur');
  await p.click('#btn-jouer');
  const etapes = await p.evaluate(() => window.__jeu.listeEtapes().map((e) => e.id));
  verifier('le menu de test propose les étapes du niveau', (await p.isVisible('#menu-test')) && etapes.length >= 8 && (await p.locator('[data-test^="etape-"]').count()) === etapes.length, JSON.stringify(etapes));
  const vus = {};
  for (const id of etapes) {
    await p.click(`[data-test="etape-${id}"]`);
    await p.waitForTimeout(500);
    const e = await etat(p);
    vus[id] = { sac: e.sac, propre: e.propre, lumiere: e.lumiere };
  }
  verifier('chaque étape pose le niveau dans le bon état',
    vus.debut.sac.length === 0 && !vus.debut.lumiere && vus.manette.sac.join() === 'manette' && vus.lumiere.lumiere && vus.cadran.propre.cadran &&
      vus.engrenages.sac.length === 2 && vus.mecanisme.propre.petit && vus.mecanisme.propre.grand && vus.cle.sac.join() === 'cle' && vus.cle.propre.couvercle === 1 && vus.serrure.propre.cle === true,
    JSON.stringify(vus));

  // Dans le noir, le coffret se regarde mais ne se manipule pas
  await p.evaluate(() => { document.getElementById('menu-test').hidden = true; window.__jeu.sauterA('debut'); });
  await p.waitForTimeout(500);
  await coffretVuDe(p, 0, 1.1);
  let e = await etat(p);
  verifier('dans le noir, le coffret se regarde quand même de près', e.mode === 'zoom' && e.objetZoome === 'coffret' && !e.lumiere, JSON.stringify([e.mode, e.objetZoome, e.lumiere]));
  let pos = await aLEcran(p, 'anneau-3');
  await p.mouse.click(pos.x, pos.y);
  await p.waitForTimeout(500);
  verifier('dans le noir, un anneau du cadran ne tourne pas et le jeu dit pourquoi', /trop sombre/.test(await message(p)) && (await etat(p)).pieces['anneau-3'] === 0, await message(p));
  await photo(p, 'etapes-coffret-dans-le-noir');
  await p.mouse.move(pos.x - 40, pos.y - 6); await p.mouse.down(); await p.mouse.move(pos.x - 20, pos.y + 50, { steps: 5 }); await p.mouse.up();
  await p.waitForTimeout(500);
  e = await etat(p);
  verifier('dans le noir, glisser sur le cadran ne le fait pas tourner non plus', e.pieces['anneau-1'] === 0 && e.pieces['anneau-2'] === 0 && e.pieces['anneau-3'] === 0, JSON.stringify(e.pieces));
  await p.evaluate(() => window.__jeu.allumer(true));
  await p.waitForTimeout(1500);
  await coffretVuDe(p, 0, 1.1);
  pos = await aLEcran(p, 'anneau-3');
  await p.mouse.click(pos.x, pos.y);
  verifier('la lumière allumée, le même anneau tourne', await attendre(p, () => window.__jeu.etat().pieces['anneau-3'] === 1, null, 15000));
  await p.evaluate(() => window.__jeu.allumer(false));
  await p.waitForTimeout(1500);
  await p.mouse.click(pos.x, pos.y);
  await p.waitForTimeout(500);
  verifier('la lumière éteinte de nouveau, le coffret se bloque de nouveau', /trop sombre/.test(await message(p)) && (await etat(p)).pieces['anneau-3'] === 1, await message(p));
  // Les engrenages ne se posent pas non plus dans le noir
  await p.evaluate(() => { window.__jeu.sauterA('engrenages'); window.__jeu.allumer(false); });
  await p.waitForTimeout(1500);
  await coffretVuDe(p, 0, -1.1);
  pos = await aLEcran(p, 'coffret');
  await p.evaluate(([x, y]) => window.__jeu.utiliserA('petit-engrenage', x, y), [pos.x, pos.y]);
  await p.waitForTimeout(400);
  e = await etat(p);
  verifier('dans le noir, un engrenage ne se pose pas sur le coffret', /trop sombre/.test(await message(p)) && e.propre.petit === false && e.sac.includes('petit-engrenage'), (await message(p)) + ' ' + JSON.stringify(e.propre));
  verifier('aucune erreur JavaScript', erreurs.length === 0, JSON.stringify(erreurs));
  await contexte.close();
}

async function scenarioDoigt(navigateur) {
  console.log('Tablette puis téléphone (doigt)');
  const { p, erreurs, contexte } = await ouvrir(navigateur, { viewport: { width: 1280, height: 800 }, hasTouch: true });
  const cdp = await contexte.newCDPSession(p);
  const envoyer = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((pt, i) => ({ x: pt.x, y: pt.y, id: i })) });
  await p.fill('#champ-prenom', 'Mauro');
  await p.tap('#btn-creer-joueur');
  await p.tap('#btn-jouer');
  await repos(p);
  await p.evaluate(() => window.__jeu.sauterA('lumiere'));
  await p.waitForTimeout(400);
  await zoomerSur(p, 'coffret');
  let pos = await aLEcran(p, pointAnneau(3));
  await p.touchscreen.tap(pos.x, pos.y);
  verifier("un appui du doigt fait avancer l'anneau du centre", await attendre(p, () => window.__jeu.etat().pieces['anneau-3'] === 1, null, 15000));
  // L'anneau extérieur attrapé par la gauche et tourné d'un tiers de tour
  const centre = await aLEcran(p, 'anneau-1');
  pos = await aLEcran(p, pointAnneau(1));
  const r = Math.hypot(pos.x - centre.x, pos.y - centre.y);
  await envoyer('touchStart', [{ x: centre.x - r, y: centre.y }]);
  for (let i = 1; i <= 10; i++) {
    const t = (i / 10) * ((Math.PI * 2) / 3);
    await envoyer('touchMove', [{ x: centre.x - r * Math.cos(t), y: centre.y - r * Math.sin(t) }]);
    await p.waitForTimeout(25);
  }
  await envoyer('touchEnd', []);
  await p.waitForTimeout(700);
  let e = await etat(p);
  verifier("le doigt fait tourner l'anneau extérieur, qui s'arrête sur un cran", e.pieces['anneau-1'] !== 0 && Number.isInteger(e.pieces['anneau-1']) && e.pieces['anneau-3'] === 1, JSON.stringify(e.pieces));

  // Carnet au doigt
  await p.tap('#btn-carnet');
  await p.waitForTimeout(300);
  verifier('le carnet s\'ouvre au doigt et montre ses notes', (await p.isVisible('#carnet')) && (await p.locator('#carnet-liste > *').count()) >= 1 && (await dansLEcran(p, ['carnet-fermer'])).length === 0);
  await photo(p, '10-tablette-carnet');
  await p.tap('#carnet-fermer');

  // La vitrine et sa boîte à molettes au doigt
  await p.keyboard.press('Escape');
  await repos(p);
  await zoomerSur(p, 'vitrine');
  pos = await aLEcran(p, 'loquet');
  await p.touchscreen.tap(pos.x, pos.y);
  verifier('le loquet se soulève au doigt', await attendre(p, () => window.__jeu.etat().propre.vitrine === true, null, 15000));
  await p.waitForTimeout(1800);
  pos = await aLEcran(p, 'boite');
  await p.touchscreen.tap(pos.x, pos.y);
  verifier('un appui du doigt sur la boîte la montre de près', await attendre(p, () => { const x = window.__jeu.etat(); return x.mode === 'zoom' && x.objetZoome === 'boite' && !x.enTransition; }, null, 30000));
  await p.waitForTimeout(500);
  pos = await aLEcran(p, 'molette-2');
  await p.touchscreen.tap(pos.x, pos.y);
  verifier('un appui du doigt fait avancer une molette d\'un cran', await attendre(p, () => window.__jeu.etat().pieces['molette-2'] === 1, null, 15000), JSON.stringify((await etat(p)).pieces));
  await photo(p, '10b-tablette-boite');
  await p.tap('#btn-retour');
  verifier('Retour, au doigt, ramène de la boîte à la vitrine', await attendre(p, () => { const x = window.__jeu.etat(); return x.mode === 'zoom' && x.objetZoome === 'vitrine' && !x.enTransition; }, null, 30000));

  // Manivelle au doigt, puis la clé
  await p.evaluate(() => window.__jeu.sauterA('mecanisme'));
  await p.waitForTimeout(400);
  await p.evaluate(() => window.__jeu.allerAuPoint(-1.2, 0));
  await repos(p);
  await zoomerSur(p, 'coffret');
  for (let i = 0; i < 9 && (await etat(p)).propre.couvercle < 1; i++) {
    const c0 = (await etat(p)).propre.couvercle;
    pos = await aLEcran(p, 'manivelle');
    await p.touchscreen.tap(pos.x, pos.y);
    await attendre(p, (c) => window.__jeu.etat().propre.couvercle > c, c0, 15000);
    await p.waitForTimeout(350);
  }
  verifier('la manivelle se tourne au doigt jusqu\'à lever le couvercle', (await etat(p)).propre.couvercle === 1, JSON.stringify((await etat(p)).propre));
  await p.waitForTimeout(600);
  pos = await aLEcran(p, 'cle');
  await p.touchscreen.tap(pos.x, pos.y);
  await repos(p);
  verifier('un appui prend la clé', (await etat(p)).examen === 'cle');
  await photo(p, '11-tablette-cle');
  verifier('aucune erreur JavaScript (tablette)', erreurs.length === 0, JSON.stringify(erreurs));
  await contexte.close();

  // Téléphone à l'horizontale : tout tient dans l'écran
  const t = await ouvrir(navigateur, { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  verifier('téléphone : « Qui joue ? » tient dans l\'écran', (await dansLEcran(t.p, ['champ-prenom', 'btn-creer-joueur'])).length === 0, JSON.stringify(await dansLEcran(t.p, ['champ-prenom', 'btn-creer-joueur'])));
  await t.p.fill('#champ-prenom', 'Mauro');
  await t.p.tap('#btn-creer-joueur');
  verifier("téléphone : l'accueil tient dans l'écran", (await dansLEcran(t.p, ['btn-jouer', 'btn-niveaux', 'btn-changer-joueur'])).length === 0, JSON.stringify(await dansLEcran(t.p, ['btn-jouer', 'btn-niveaux', 'btn-changer-joueur'])));
  await photo(t.p, '12-telephone-accueil');
  await t.p.tap('#btn-jouer');
  await repos(t.p);
  const tailles = await t.p.evaluate(() => ['btn-carnet', 'btn-sac', 'btn-menu'].map((id) => { const r = document.getElementById(id).getBoundingClientRect(); return Math.round(Math.min(r.width, r.height)); }));
  verifier('téléphone : sac, carnet et menu font au moins 44 px', tailles.every((n) => n >= 44), JSON.stringify(tailles));
  await t.p.evaluate(() => window.__jeu.sauterA('serrure'));
  await t.p.waitForTimeout(400);
  await zoomerSur(t.p, 'serrure');
  const pos2 = await aLEcran(t.p, 'cle-serrure');
  await t.p.touchscreen.tap(pos2.x, pos2.y);
  const suite = await t.p.waitForSelector('#suite:not([hidden])', { timeout: 150000 }).then(() => true, () => false);
  const horsSuite = suite ? await dansLEcran(t.p, ['suite-texte', 'btn-suite']) : ['suite'];
  verifier('téléphone : la clé tournée du doigt mène à « Facile hein ? », qui tient dans l\'écran', suite && horsSuite.length === 0, JSON.stringify(horsSuite));
  await photo(t.p, '13-telephone-facile');
  await t.p.tap('#btn-suite');
  await attendre(t.p, () => window.__jeu.etat().mode === 'portes');
  await t.p.waitForTimeout(700);
  const portesT = await t.p.evaluate(() => { const j = window.__jeu; return [j.aLEcran([-0.42, 1.2, -4.9]), j.aLEcran([0.42, 1.2, -4.9])]; });
  verifier('téléphone : les deux portes sont à l\'écran', portesT[0].devant && portesT[1].devant, JSON.stringify(portesT));
  await photo(t.p, '13b-telephone-portes');
  await t.p.touchscreen.tap(portesT[1].x, portesT[1].y);
  await t.p.waitForTimeout(400);
  verifier('téléphone : « Savièse » est fermée à clé au doigt aussi', /Savièse » est fermée à clé/.test(await message(t.p)), await message(t.p));
  await t.p.touchscreen.tap(portesT[0].x, portesT[0].y);
  const fin = await t.p.waitForSelector('#fin:not([hidden])', { timeout: 20000 }).then(() => true, () => false);
  const hors = fin ? await dansLEcran(t.p, ['fin-temps', 'btn-fin-suite', 'btn-fin-rejouer']) : ['fin'];
  verifier("téléphone : « Auvernier » mène à l'écran de fin, qui tient dans l'écran", fin && hors.length === 0, JSON.stringify(hors));
  await photo(t.p, '13-telephone-fin');
  await t.p.touchscreen.tap(...(await t.p.locator('#btn-fin-suite').boundingBox().then((b) => [b.x + b.width / 2, b.y + b.height / 2])));
  await attendre(t.p, () => window.__jeu.etat().entree && window.__jeu.etat().entree.t >= 6.4, null, 60000);
  await photo(t.p, '13c-telephone-entree');
  const bientotT = await t.p.waitForSelector('#bientot:not([hidden])', { timeout: 60000 }).then(() => true, () => false);
  await t.p.waitForTimeout(1100);
  const horsB = bientotT ? await dansLEcran(t.p, ['btn-bientot-accueil']) : ['bientot'];
  verifier("téléphone : « Suite » joue l'entrée du niveau 2, et « arrive bientôt » tient dans l'écran", bientotT && horsB.length === 0, JSON.stringify(horsB));
  await photo(t.p, '13d-telephone-bientot');
  await t.p.touchscreen.tap(...(await t.p.locator('#btn-bientot-accueil').boundingBox().then((b) => [b.x + b.width / 2, b.y + b.height / 2])));
  verifier("téléphone : retour à l'accueil après l'entrée", (await attendre(t.p, () => window.__jeu.etat().mode === 'piece')) && (await t.p.isVisible('#accueil')));
  verifier('aucune erreur JavaScript (téléphone)', t.erreurs.length === 0, JSON.stringify(t.erreurs));
  await t.contexte.close();
}

(async () => {
  if (!url) await lancerServeur();
  const navigateur = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  try {
    await scenarioNiveau(navigateur);
    await scenarioEtapes(navigateur);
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
