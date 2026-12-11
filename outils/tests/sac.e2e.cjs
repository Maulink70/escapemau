// Test de bout en bout de la manipulation et du sac : pièces qu'on manipule (tiroir,
// manette, anneaux), objets tenus devant les yeux (qu'on tourne, ou qu'on attrape pour
// les emporter), sac (icône toujours affichée, cadre de carrés, assemblage, utilisation sur le décor), sortie
// de la vue rapprochée en dézoomant.
// Usage : npm run build && npm test
//         node outils/tests/sac.e2e.cjs http://localhost:4173 [dossier de captures]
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
const attendre = (p, f, arg) => p.waitForFunction(f, arg, { timeout: 60000, polling: 100 }).then(() => true, () => false);
const photo = async (p, nom) => {
  if (!captures) return;
  fs.mkdirSync(captures, { recursive: true });
  await p.waitForTimeout(500);
  await p.screenshot({ path: path.join(captures, nom + '.png') });
};
const centre = (p, selecteur) => p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, l: r.width, h: r.height, gauche: r.left, haut: r.top, bas: r.bottom, droite: r.right }; }, selecteur);

async function glisserSouris(p, x0, y0, x1, y1, pas = 8) {
  await p.mouse.move(x0, y0);
  await p.mouse.down();
  await p.mouse.move(x1, y1, { steps: pas });
  await p.mouse.up();
}

/** Gestes au doigt (un ou deux doigts) envoyés directement au navigateur. */
async function doigts(p) {
  const cdp = await p.context().newCDPSession(p);
  const envoyer = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((pt, i) => ({ x: pt.x, y: pt.y, id: i })) });
  return {
    /**
     * Deux appuis rapprochés. Les quatre commandes partent d'un bloc, sans attendre la réponse
     * de chacune : le navigateur de test met plus d'une demi-seconde à répondre, et l'appui
     * durerait trop longtemps pour être reconnu.
     */
    async doubleAppui(x, y) {
      await Promise.all([
        envoyer('touchStart', [{ x, y }]),
        envoyer('touchEnd', []),
        envoyer('touchStart', [{ x, y }]),
        envoyer('touchEnd', []),
      ]);
    },
    async glisser(x0, y0, x1, y1, pas = 10) {
      await envoyer('touchStart', [{ x: x0, y: y0 }]);
      for (let i = 1; i <= pas; i++) {
        await envoyer('touchMove', [{ x: x0 + ((x1 - x0) * i) / pas, y: y0 + ((y1 - y0) * i) / pas }]);
        await p.waitForTimeout(25);
      }
      await envoyer('touchEnd', []);
    },
    /** Deux doigts autour de (cx, cy) dont l'écart passe de e0 à e1 pixels. */
    async pincer(cx, cy, e0, e1, pas = 12) {
      const pts = (e) => [{ x: cx - e / 2, y: cy }, { x: cx + e / 2, y: cy }];
      await envoyer('touchStart', pts(e0));
      for (let i = 1; i <= pas; i++) {
        await envoyer('touchMove', pts(e0 + ((e1 - e0) * i) / pas));
        await p.waitForTimeout(25);
      }
      await envoyer('touchEnd', []);
    },
  };
}

/** Fait glisser le regard jusqu'à ce que le point voulu soit bien à l'écran. */
async function tournerVers(p, id) {
  const { width: l, height: h } = p.viewportSize();
  for (let i = 0; i < 16; i++) {
    const pos = await aLEcran(p, id);
    if (pos.devant && pos.x > l * 0.2 && pos.x < l * 0.8 && pos.y > h * 0.15 && pos.y < h * 0.8) return pos;
    const dx = pos.derriere ? 220 : pos.x < l * 0.2 ? 160 : pos.x > l * 0.8 ? -160 : 0;
    const dy = pos.derriere ? 0 : pos.y > h * 0.8 ? -90 : pos.y < h * 0.15 ? 90 : 0;
    await p.mouse.move(l / 2, h / 2); await p.mouse.down(); await p.mouse.move(l / 2 + dx, h / 2 + dy, { steps: 4 }); await p.mouse.up();
    await p.waitForTimeout(350);
  }
  return aLEcran(p, id);
}

async function ouvrir(navigateur, options) {
  const contexte = await navigateur.newContext({ serviceWorkers: 'block', ...options });
  const p = await contexte.newPage();
  const erreurs = [];
  p.on('pageerror', (e) => erreurs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
  await p.goto(url + '/');
  await p.waitForFunction(() => window.__jeu);
  return { p, erreurs, contexte };
}

/** Passe « Qui joue ? » (un joueur de test) puis l'accueil, à la souris ou au doigt. */
async function entrer(p, doigt = false) {
  const appui = (s) => (doigt ? p.tap(s) : p.click(s));
  await p.fill('#champ-prenom', 'Test');
  await appui('#btn-creer-joueur');
  await appui('#btn-jouer');
}

async function scenarioOrdinateur(navigateur) {
  console.log('Ordinateur (souris) : du tiroir à la lumière');
  const { p, erreurs, contexte } = await ouvrir(navigateur, { viewport: { width: 1280, height: 720 } });
  await entrer(p);
  let c = await centre(p, '#btn-sac');
  verifier("l'icône du sac est en bas à gauche", (await p.isVisible('#btn-sac')) && c.gauche < 40 && c.bas > 680 && c.l >= 56, JSON.stringify(c));
  verifier('sac vide : pas de pastille de nombre', !(await p.isVisible('#sac-nombre')));
  await p.click('#btn-sac');
  await p.waitForTimeout(250);
  verifier("sac vide : le cadre s'ouvre quand même et le dit", (await etat(p)).sacOuvert && (await p.isVisible('#sac')) && (await p.isVisible('#sac-vide')) && /sac est vide/.test(await p.textContent('#sac-vide')));
  await p.click('#sac-fermer');
  await p.waitForTimeout(200);
  verifier('la croix du cadre referme le sac', !(await etat(p)).sacOuvert && !(await p.isVisible('#sac')) && (await p.isVisible('#btn-sac')));

  // Le tiroir : un appui l'ouvre
  await zoomerSur(p, 'tiroir');
  verifier("l'aide dit comment ouvrir le tiroir", /tiroir/.test(await message(p)), await message(p));
  let pos = await aLEcran(p, 'tiroir-bureau');
  await p.mouse.click(pos.x, pos.y);
  verifier("un appui ouvre le tiroir", await attendre(p, () => window.__jeu.etat().pieces['tiroir-bureau'] === 1));
  await p.waitForTimeout(300);
  let e = await etat(p);
  verifier('tiroir ouvert : la poignée en bois est à prendre', e.proches.includes('poignee'), JSON.stringify(e.proches));
  await photo(p, '01-tiroir-ouvert');
  // … un autre appui le referme, puis on le tire à la souris
  pos = await aLEcran(p, 'tiroir-bureau');
  await p.mouse.click(pos.x - 180, pos.y); // sur la façade, à gauche
  verifier('un autre appui le referme', await attendre(p, () => window.__jeu.etat().pieces['tiroir-bureau'] === 0));
  await p.waitForTimeout(300);
  pos = await aLEcran(p, 'tiroir-bureau');
  await glisserSouris(p, pos.x, pos.y, pos.x, pos.y + 260, 10);
  verifier('on ouvre aussi le tiroir en le tirant', await attendre(p, () => window.__jeu.etat().pieces['tiroir-bureau'] === 1));
  await p.waitForTimeout(300);

  // La poignée : on la prend, elle flotte devant les yeux, puis va dans le sac
  pos = await aLEcran(p, 'poignee');
  await p.mouse.click(pos.x, pos.y);
  await repos(p);
  e = await etat(p);
  verifier('un appui sur la poignée la prend en main', e.examen === 'poignee');
  verifier('bouton « Mettre dans le sac »', (await p.textContent('#btn-examen')) === 'Mettre dans le sac' && (await p.isVisible('#btn-examen')));
  verifier("l'aide dit qu'on peut l'emporter ou le tourner", /emporter/.test(await message(p)), await message(p));
  const avant = await p.screenshot();
  await glisserSouris(p, 180, 520, 340, 590);
  await p.waitForTimeout(400);
  const apres = await p.screenshot();
  e = await etat(p);
  verifier("glisser à côté de l'objet tenu le fait tourner (il reste tenu)", !avant.equals(apres) && e.examen === 'poignee' && e.porte === null);
  await photo(p, '02-poignee-en-main');
  await p.click('#btn-examen');
  verifier('la poignée arrive dans le sac', await attendre(p, () => window.__jeu.etat().sac.includes('poignee') && !window.__jeu.etat().examen));
  verifier('la pastille du sac affiche 1', (await p.textContent('#sac-nombre')) === '1' && (await p.isVisible('#sac-nombre')));
  e = await etat(p);
  verifier('on est toujours devant le tiroir', e.mode === 'zoom' && e.objetZoome === 'tiroir');

  // Sortir de la vue rapprochée en dézoomant (molette)
  await p.mouse.move(640, 360);
  for (let i = 0; i < 8 && (await etat(p)).mode === 'zoom'; i++) { await p.mouse.wheel(0, 120); await p.waitForTimeout(120); }
  await repos(p);
  verifier('dézoomer fait sortir de la vue rapprochée', (await etat(p)).mode === 'piece');

  // La tasse : on l'examine, puis elle retourne à sa place
  await zoomerSur(p, 'tasse');
  pos = await aLEcran(p, 'tasse-en-main');
  await p.mouse.click(pos.x, pos.y);
  await repos(p);
  verifier('la tasse se prend en main', (await etat(p)).examen === 'tasse-en-main');
  verifier('bouton « Reposer »', (await p.textContent('#btn-examen')) === 'Reposer');
  verifier("pendant qu'on tient un objet, l'icône du sac reste affichée", await p.isVisible('#btn-sac'));
  await glisserSouris(p, 640, 300, 640, 440);
  await photo(p, '03-tasse-fond');
  await p.keyboard.press('Escape');
  await repos(p);
  e = await etat(p);
  verifier('Échap repose la tasse (elle ne va pas dans le sac)', e.examen === null && e.sac.length === 1 && e.mode === 'zoom');
  await p.click('#btn-retour');
  await repos(p);
  verifier('le bouton Retour ramène dans la pièce', (await etat(p)).mode === 'piece');
  c = await centre(p, '#btn-sac');

  // La tige : prise, elle disparaît de l'étagère
  await zoomerSur(p, 'tige');
  pos = await aLEcran(p, 'tige');
  await p.mouse.click(pos.x, pos.y);
  await repos(p);
  verifier('la tige se prend en main', (await etat(p)).examen === 'tige');
  await p.click('#btn-retour');
  verifier('Retour range la tige dans le sac', await attendre(p, () => window.__jeu.etat().sac.length === 2));
  await repos(p);
  e = await etat(p);
  verifier("la tige n'est plus sur l'étagère et on revient dans la pièce", e.mode === 'piece' && !e.proches.includes('tige') && e.proches.includes('peluche'), JSON.stringify(e.proches));

  // Le sac : un petit cadre au-dessus de l'icône, on continue de jouer à côté
  await p.click('#btn-sac');
  await p.waitForTimeout(400);
  let a = await centre(p, '.case[data-article="poignee"]');
  let b = await centre(p, '.case[data-article="tige"]');
  c = await centre(p, '#btn-sac');
  e = await etat(p);
  const cadre = await centre(p, '#sac');
  verifier("le sac ouvert : un petit cadre au-dessus de l'icône, avec deux carrés côte à côte", e.sacOuvert && (await p.locator('.case').count()) === 2 && cadre.bas <= c.haut && cadre.gauche < 40 && cadre.l <= 340 && cadre.h <= 150 && a.bas <= c.haut && b.gauche > a.droite && a.l <= 72 && a.h <= 72 && !(await p.isVisible('#sac-vide')), JSON.stringify([cadre, a, b]));
  verifier("sac ouvert : l'icône et le carnet restent là, aucun objet n'est mis en surbrillance", (await p.isVisible('#btn-sac')) && (await p.isVisible('#btn-carnet')) && e.halos === undefined && e.proches.length > 0, JSON.stringify(e.proches));
  await photo(p, '04-sac-ouvert');
  const ici = e.position;
  // … on tourne le regard vers un point du sol, puis on y va d'un clic
  const sol = await tournerVers(p, [1.2, 0, 1.9]);
  await p.mouse.click(sol.x, sol.y);
  await repos(p);
  e = await etat(p);
  verifier('sac ouvert : on regarde autour de soi et on marche toujours dans la pièce', Math.hypot(e.position[0] - ici[0], e.position[1] - ici[1]) > 0.5 && e.mode === 'piece' && e.sacOuvert, JSON.stringify([ici, e.position]));
  // Un appui sur un carré : l'objet vient devant les yeux, le sac se referme
  await p.click('.case[data-article="poignee"]');
  await repos(p);
  e = await etat(p);
  verifier('un appui sur un carré amène l\'objet devant les yeux et referme le sac', e.montre === 'poignee' && !e.sacOuvert && !(await p.isVisible('.case')));
  verifier('son nom, sa description et « Remettre dans le sac »', /Poignée en bois/.test(await p.textContent('#lieu')) && /bois tourné/.test(await p.textContent('#examen-description')) && (await p.textContent('#btn-examen')) === 'Remettre dans le sac');
  verifier("l'aide dit de le faire glisser là où l'on veut s'en servir", /Fais glisser/.test(await message(p)), await message(p));
  await photo(p, '04b-objet-sorti-du-sac');
  let vue = await p.screenshot();
  await glisserSouris(p, 180, 520, 340, 590);
  await p.waitForTimeout(400);
  verifier('glisser à côté le fait tourner', !vue.equals(await p.screenshot()) && (await etat(p)).montre === 'poignee');
  await p.click('#btn-examen');
  await repos(p);
  e = await etat(p);
  verifier('« Remettre dans le sac » le range', e.montre === null && e.sac.length === 2 && !(await p.isVisible('#btn-examen')));
  // Objet devant les yeux : l'icône du sac reste là ; un appui dessus le range et rouvre le sac
  await p.click('#btn-sac');
  await p.waitForTimeout(300);
  await p.click('.case[data-article="poignee"]');
  await repos(p);
  verifier("objet devant les yeux : l'icône du sac reste affichée", (await etat(p)).montre === 'poignee' && (await p.isVisible('#btn-sac')));
  await p.click('#btn-sac');
  await repos(p);
  e = await etat(p);
  verifier("un appui sur l'icône range l'objet et rouvre le sac", e.montre === null && e.sacOuvert && e.sac.length === 2 && (await p.isVisible('.case[data-article="poignee"]')));
  // On l'attrape et on le lâche là où il n'y a rien : il retourne dans le sac
  await p.click('.case[data-article="poignee"]');
  await repos(p);
  await p.mouse.move(640, 360); await p.mouse.down(); await p.mouse.move(660, 345, { steps: 3 }); await p.mouse.move(900, 200, { steps: 6 });
  await p.waitForTimeout(300);
  e = await etat(p);
  verifier("glisser en partant de l'objet l'emporte : les boutons reviennent", e.porte === 'poignee' && e.montre === null && (await p.isVisible('#btn-sac')) && !(await p.isVisible('#btn-examen')));
  await photo(p, '04c-objet-emporte');
  await p.mouse.move(640, 80, { steps: 4 }); await p.mouse.up();
  await p.waitForTimeout(250);
  e = await etat(p);
  verifier("lâché là où il n'y a rien à faire : il retourne dans le sac", e.porte === null && e.sac.includes('poignee') && /rien à faire ici/.test(await message(p)), await message(p));
  await repos(p);
  // Assemblage : la tige glissée sur la poignée
  await p.click('#btn-sac');
  await p.waitForTimeout(300);
  a = await centre(p, '.case[data-article="tige"]');
  b = await centre(p, '.case[data-article="poignee"]');
  await glisserSouris(p, a.x, a.y, b.x, b.y, 8);
  await p.waitForTimeout(300);
  e = await etat(p);
  verifier('glisser la tige sur la poignée donne la manette', e.sac.length === 1 && e.sac[0] === 'manette', JSON.stringify(e.sac));
  verifier('le message annonce l\'assemblage', /assemblé : Manette/.test(await message(p)), await message(p));
  verifier('la manette vient devant les yeux, sac refermé', e.montre === 'manette' && !e.sacOuvert && /Manette/.test(await p.textContent('#lieu')));
  await p.waitForTimeout(700);
  await photo(p, '05-manette-assemblee');
  await p.keyboard.press('Escape');
  await repos(p);
  verifier('Échap la range dans le sac', (await etat(p)).montre === null && (await etat(p)).sac.join() === 'manette');
  // Deux objets qui ne vont pas ensemble
  await p.evaluate(() => window.__jeu.donner('tige'));
  await p.click('#btn-sac');
  await p.waitForTimeout(300);
  a = await centre(p, '.case[data-article="tige"]');
  b = await centre(p, '.case[data-article="manette"]');
  await glisserSouris(p, a.x, a.y, b.x, b.y, 8);
  await p.waitForTimeout(200);
  e = await etat(p);
  verifier('deux objets qui ne vont pas ensemble : refus', /ne vont pas ensemble/.test(await message(p)) && e.sac.length === 2 && e.sacOuvert);
  await p.click('#btn-sac');
  await p.waitForTimeout(200);
  verifier("un autre appui sur l'icône referme le sac", !(await p.isVisible('.case')) && !(await etat(p)).sacOuvert && (await p.isVisible('#btn-sac')));

  // L'interrupteur : un carré glissé du sac sur le décor, puis la manette portée à la main
  await zoomerSur(p, 'interrupteur');
  verifier("l'aide dit qu'il manque la manette", /manque la manette/.test(await message(p)), await message(p));
  await p.click('#btn-sac');
  await p.waitForTimeout(300);
  a = await centre(p, '.case[data-article="tige"]');
  await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(700, 300, { steps: 6 });
  verifier("glisser un carré hors du sac : son image suit le doigt", (await p.isVisible('#fantome')) && (await etat(p)).sacOuvert);
  pos = await aLEcran(p, 'interrupteur');
  await p.mouse.move(pos.x, pos.y, { steps: 4 }); await p.mouse.up();
  await p.waitForTimeout(200);
  verifier('la tige seule ne va pas sur l\'interrupteur', /Ça ne va pas ici/.test(await message(p)) && (await etat(p)).sac.includes('tige'), await message(p));
  await p.click('.case[data-article="manette"]');
  await repos(p);
  pos = await aLEcran(p, 'interrupteur');
  await p.mouse.move(640, 360); await p.mouse.down(); await p.mouse.move(655, 350, { steps: 3 }); await p.mouse.move(pos.x + 60, pos.y - 40, { steps: 5 });
  await p.waitForTimeout(300);
  verifier("la manette sortie du sac s'attrape", (await etat(p)).porte === 'manette');
  await photo(p, '06-manette-portee');
  await p.mouse.move(pos.x, pos.y, { steps: 3 }); await p.mouse.up();
  await p.waitForTimeout(300);
  e = await etat(p);
  verifier('lâchée sur l\'interrupteur, elle s\'y pose', !e.sac.includes('manette') && e.porte === null && e.propre.manette === true && /emboîte/.test(await message(p)), await message(p));
  await photo(p, '06b-manette-posee');
  pos = await aLEcran(p, 'manette-interrupteur');
  await p.mouse.click(pos.x, pos.y);
  verifier('un appui bascule la manette : la lumière s\'allume', await attendre(p, () => window.__jeu.etat().lumiere === true && window.__jeu.etat().pieces['manette-interrupteur'] === 1));
  await p.waitForTimeout(1500);
  await photo(p, '07-lumiere');
  await p.keyboard.press('Escape');
  await repos(p);

  // Le cadran du coffret : les anneaux tournent par crans
  await zoomerSur(p, 'coffret');
  pos = await aLEcran(p, 'anneau-3');
  await p.mouse.click(pos.x, pos.y);
  await p.waitForTimeout(500);
  verifier("un appui fait avancer l'anneau du centre d'un cran", (await etat(p)).pieces['anneau-3'] === 1, JSON.stringify((await etat(p)).pieces));
  // On attrape l'anneau extérieur par le haut et on le fait tourner d'un quart de tour
  const bord = await aLEcran(p, [-0.078, 0.8814, 0.196]);
  const r = Math.hypot(bord.x - pos.x, bord.y - pos.y);
  await p.mouse.move(pos.x, pos.y - r); await p.mouse.down();
  for (let i = 1; i <= 8; i++) { const t = (i / 8) * (Math.PI / 2); await p.mouse.move(pos.x + r * Math.sin(t), pos.y - r * Math.cos(t)); }
  await p.mouse.up();
  await p.waitForTimeout(500);
  e = await etat(p);
  verifier("on fait tourner l'anneau extérieur du doigt", e.pieces['anneau-1'] !== 0 && e.pieces['anneau-3'] === 1 && Math.abs(e.azimut) < 1, JSON.stringify(e.pieces) + ' azimut ' + e.azimut);
  await photo(p, '08-cadran');

  // Recommencer remet tout en place
  await p.evaluate(() => window.__jeu.recommencer());
  await p.waitForTimeout(500);
  e = await etat(p);
  verifier('Recommencer vide le sac, referme le tiroir et éteint', e.sac.length === 0 && e.pieces['tiroir-bureau'] === 0 && e.pieces['poignee'] === 0 && !e.lumiere && e.mode === 'piece' && e.lieu === 'A');
  verifier('aucune erreur JavaScript', erreurs.length === 0, JSON.stringify(erreurs));
  await contexte.close();
}

async function scenarioTablette(navigateur) {
  console.log('Tablette (doigt)');
  const { p, erreurs, contexte } = await ouvrir(navigateur, { viewport: { width: 1280, height: 800 }, hasTouch: true });
  const d = await doigts(p);
  await entrer(p, true);
  // Double appui sur la tige, puis un appui pour la prendre
  await p.evaluate(() => window.__jeu.allerA('C'));
  await repos(p);
  let pos = await aLEcran(p, 'tige');
  await d.doubleAppui(pos.x, pos.y);
  verifier('double appui : vue rapprochée de la tige', await attendre(p, () => window.__jeu.etat().mode === 'zoom' && !window.__jeu.etat().enTransition));
  await p.waitForTimeout(500);
  verifier("l'aide dit comment prendre la tige", /prendre/.test(await message(p)), await message(p));
  pos = await aLEcran(p, 'tige');
  await p.touchscreen.tap(pos.x, pos.y);
  await repos(p);
  verifier('un appui prend la tige', (await etat(p)).examen === 'tige');
  const avant = await p.screenshot();
  await d.glisser(200, 600, 340, 520);
  await p.waitForTimeout(400);
  verifier("le doigt posé à côté fait tourner l'objet tenu", !avant.equals(await p.screenshot()) && (await etat(p)).examen === 'tige');
  await p.tap('#btn-examen');
  verifier('« Mettre dans le sac » au doigt', await attendre(p, () => window.__jeu.etat().sac.includes('tige')));
  await repos(p);

  // Resserrer deux doigts fait sortir de la vue rapprochée
  await p.evaluate(() => { const j = window.__jeu; j.zoomerSur(j.listeObjets().find((o) => o.id === 'peluche')); });
  await attendre(p, () => window.__jeu.etat().mode === 'zoom' && !window.__jeu.etat().enTransition);
  await p.waitForTimeout(400);
  let e = await etat(p);
  const d0 = e.distance;
  await d.pincer(640, 400, 200, 300);
  await p.waitForTimeout(300);
  e = await etat(p);
  verifier('écarter deux doigts rapproche de la peluche', e.mode === 'zoom' && e.distance < d0, `${d0} → ${e.distance}`);
  await d.pincer(640, 400, 420, 150);
  await p.waitForTimeout(300);
  await repos(p);
  verifier('resserrer deux doigts fait ressortir dans la pièce', (await etat(p)).mode === 'piece');

  // Le tiroir tiré au doigt
  await zoomerSur(p, 'tiroir');
  pos = await aLEcran(p, 'tiroir-bureau');
  await d.glisser(pos.x, pos.y, pos.x, pos.y + 280, 12);
  verifier('le tiroir se tire au doigt', await attendre(p, () => window.__jeu.etat().pieces['tiroir-bureau'] === 1));
  await p.waitForTimeout(300);
  pos = await aLEcran(p, 'poignee');
  await p.touchscreen.tap(pos.x, pos.y);
  await repos(p);
  // La poignée tenue devant les yeux : on l'attrape du doigt et on l'emporte
  await d.glisser(640, 400, 940, 260, 10);
  await p.waitForTimeout(300);
  let e2 = await etat(p);
  verifier("la poignée attrapée du doigt puis lâchée va dans le sac", e2.sac.length === 2 && e2.examen === null && e2.porte === null && /dans le sac|Ça ne va pas ici/.test(await message(p)), JSON.stringify(e2.sac) + (await message(p)));
  await repos(p);
  await p.tap('#btn-retour');
  await repos(p);

  // Assemblage au doigt, puis le carré de la manette glissé du sac jusqu'à l'interrupteur
  await p.tap('#btn-sac');
  await p.waitForTimeout(300);
  let a = await p.evaluate(() => { const r = document.querySelector('.case[data-article="poignee"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  let b = await p.evaluate(() => { const r = document.querySelector('.case[data-article="tige"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await d.glisser(a.x, a.y, b.x, b.y, 8);
  await p.waitForTimeout(300);
  e = await etat(p);
  verifier('assemblage au doigt : la manette, montrée devant les yeux', e.sac.join() === 'manette' && e.montre === 'manette', e.sac.join());
  await p.waitForTimeout(700);
  await photo(p, '09-tablette-manette');
  await p.tap('#btn-examen');
  await repos(p);
  verifier('« Remettre dans le sac » au doigt', (await etat(p)).montre === null);
  await zoomerSur(p, 'interrupteur');
  await p.tap('#btn-sac');
  await p.waitForTimeout(300);
  await photo(p, '09b-tablette-sac-ouvert');
  a = await p.evaluate(() => { const r = document.querySelector('.case[data-article="manette"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  pos = await aLEcran(p, 'interrupteur');
  await d.glisser(a.x, a.y, pos.x, pos.y, 10);
  await p.waitForTimeout(300);
  e = await etat(p);
  verifier("le carré de la manette glissé du doigt sur l'interrupteur la pose (le sac vide se referme)", e.sac.length === 0 && e.propre.manette === true && !e.sacOuvert && !(await p.isVisible('.case')), await message(p));
  pos = await aLEcran(p, 'manette-interrupteur');
  await d.glisser(pos.x, pos.y - 30, pos.x, pos.y + 50, 6);
  verifier('la manette se bascule en glissant le doigt', await attendre(p, () => window.__jeu.etat().lumiere === true));
  await photo(p, '10-tablette-lumiere');

  const tailles = await p.evaluate(() => ['btn-retour', 'btn-menu'].map((id) => { const r = document.getElementById(id).getBoundingClientRect(); return Math.round(r.height); }));
  verifier('le bouton Retour est gros (au moins 56 px de haut)', tailles[0] >= 56, JSON.stringify(tailles));
  verifier('aucune erreur JavaScript', erreurs.length === 0, JSON.stringify(erreurs));
  await contexte.close();
}

async function scenarioPetitsEcrans(navigateur) {
  console.log('Téléphone à l\'horizontale et tablette à la verticale');
  const t = await ouvrir(navigateur, { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  await entrer(t.p, true);
  await t.p.evaluate(() => { window.__jeu.donner('poignee'); window.__jeu.donner('tige'); });
  await t.p.tap('#btn-sac');
  await t.p.waitForTimeout(500);
  const cases = await t.p.evaluate(() => [...document.querySelectorAll('.case')].map((c) => { const r = c.getBoundingClientRect(); return { haut: r.top, bas: r.bottom, gauche: r.left, droite: r.right, l: r.width }; }));
  const cadreT = await centre(t.p, '#sac');
  const iconeT = await centre(t.p, '#btn-sac');
  verifier("téléphone : le sac ouvert est un petit cadre au-dessus de l'icône, tout entier dans l'écran", cases.length === 2 && cadreT.haut >= 0 && cadreT.bas <= iconeT.haut && cadreT.gauche >= 0 && cadreT.droite <= 844 && cases.every((c) => c.bas <= cadreT.bas && c.haut >= cadreT.haut && c.l >= 44), JSON.stringify([cadreT, cases]));
  await photo(t.p, '11-telephone-sac');
  await t.p.tap('.case[data-article="tige"]');
  await repos(t.p);
  const dans = await t.p.evaluate(() => ['btn-examen', 'examen-description', 'btn-retour'].map((id) => { const r = document.getElementById(id).getBoundingClientRect(); return r.width > 0 && r.top >= 0 && r.bottom <= window.innerHeight && r.left >= 0 && r.right <= window.innerWidth; }));
  verifier('téléphone : l\'objet sorti du sac, sa description et son bouton tiennent dans l\'écran', (await etat(t.p)).montre === 'tige' && dans.every(Boolean), JSON.stringify(dans));
  await photo(t.p, '11b-telephone-objet');
  verifier('téléphone : aucune erreur JavaScript', t.erreurs.length === 0, JSON.stringify(t.erreurs));
  await t.contexte.close();

  const v = await ouvrir(navigateur, { viewport: { width: 800, height: 1280 }, hasTouch: true });
  await entrer(v.p, true);
  await v.p.evaluate(() => { window.__jeu.donner('manette'); });
  await v.p.tap('#btn-sac');
  await v.p.waitForTimeout(500);
  const cv = await v.p.evaluate(() => { const r = document.querySelector('.case').getBoundingClientRect(); const i = document.getElementById('btn-sac').getBoundingClientRect(); return { haut: r.top / window.innerHeight, bas: r.bottom, droite: r.right, gauche: r.left, icone: i.top }; });
  verifier("tablette à la verticale : le carré du sac est en bas à gauche, juste au-dessus de l'icône", cv.haut > 0.8 && cv.bas <= cv.icone && cv.gauche >= 0 && cv.droite < 400, JSON.stringify(cv));
  await photo(v.p, '12-tablette-verticale-sac');
  await v.contexte.close();
}

(async () => {
  if (!url) await lancerServeur();
  const navigateur = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  try {
    await scenarioOrdinateur(navigateur);
    await scenarioTablette(navigateur);
    await scenarioPetitsEcrans(navigateur);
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
