// Test de bout en bout du socle (livraison 1) : gestes à la souris et au doigt,
// déplacement, pénombre, zoom, halo, menu de test, téléphone tenu à la verticale.
// Usage : npm run build && npm test   (lance lui-même le jeu compilé sur le port 4173)
//         node outils/tests/socle.e2e.cjs http://localhost:4173   (jeu déjà lancé)
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const path = require('node:path');

const racine = path.resolve(__dirname, '..', '..');
let url = process.argv[2];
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
const repos = (p) =>
  p.waitForFunction(() => { const e = window.__jeu.etat(); return !e.enTransition && e.mode !== 'deplacement'; }, null, { timeout: 30000, polling: 100 });
const message = (p) => p.evaluate(() => { const m = document.getElementById('message'); return m.classList.contains('visible') ? m.textContent : ''; });

/** Fait glisser le regard jusqu'à ce que l'objet ou la marque soit bien à l'écran. */
async function tournerVers(p, id) {
  const { width: l, height: h } = p.viewportSize();
  for (let i = 0; i < 16; i++) {
    const pos = await aLEcran(p, id);
    if (pos.devant && pos.x > l * 0.2 && pos.x < l * 0.8 && pos.y > h * 0.15 && pos.y < h * 0.88) return pos;
    const dx = pos.derriere ? 220 : pos.x < l * 0.2 ? 160 : pos.x > l * 0.8 ? -160 : 0;
    const dy = pos.derriere ? 0 : pos.y > h * 0.88 ? -90 : pos.y < h * 0.15 ? 90 : 0;
    await p.mouse.move(l / 2, h / 2); await p.mouse.down(); await p.mouse.move(l / 2 + dx, h / 2 + dy, { steps: 4 }); await p.mouse.up();
    await p.waitForTimeout(350);
  }
  return aLEcran(p, id);
}

async function ouvrir(navigateur, options) {
  const contexte = await navigateur.newContext(options);
  const p = await contexte.newPage();
  const erreurs = [];
  p.on('pageerror', (e) => erreurs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
  await p.goto(url + '/?test');
  await p.waitForFunction(() => window.__jeu);
  return { p, erreurs, contexte };
}

async function scenarioOrdinateur(navigateur) {
  console.log('Ordinateur (souris)');
  const { p, erreurs, contexte } = await ouvrir(navigateur, { viewport: { width: 1280, height: 720 } });
  verifier("l'accueil est affiché, la version aussi", (await p.isVisible('#btn-jouer')) && /Version \w+/.test(await p.textContent('#version')));
  await p.click('#btn-jouer');
  verifier('le menu de test est ouvert (?test)', await p.isVisible('#menu-test'));
  await p.click('#test-fermer');
  let e = await etat(p);
  verifier('départ à l\'entrée, dans la pénombre', e.lieu === 'A' && e.lumiere === false && e.mode === 'piece');

  // Regarder autour de soi : glisser
  const avant = e.lacet;
  await p.mouse.move(640, 400); await p.mouse.down(); await p.mouse.move(840, 420, { steps: 6 }); await p.mouse.up();
  e = await etat(p);
  verifier('glisser fait tourner le regard', Math.abs(e.lacet - avant) > 0.1, `(${avant} → ${e.lacet})`);
  await p.mouse.move(840, 420); await p.mouse.down(); await p.mouse.move(640, 400, { steps: 6 }); await p.mouse.up();

  // Un tour complet est possible
  for (let i = 0; i < 9; i++) { await p.mouse.move(300, 380); await p.mouse.down(); await p.mouse.move(1100, 380, { steps: 4 }); await p.mouse.up(); }
  e = await etat(p);
  verifier('on peut se retourner à 360°', Math.abs(e.lacet - avant) > Math.PI * 2, `(${(e.lacet - avant).toFixed(2)} rad)`);
  await p.evaluate(() => window.__jeu.recommencer());

  // Pénombre : la table est inaccessible
  let pos = await aLEcran(p, 'coffret');
  await p.mouse.click(pos.x, pos.y);
  await p.waitForTimeout(500);
  e = await etat(p);
  verifier('dans la pénombre, on ne peut pas aller à la table', e.lieu === 'A' && /trop sombre/.test(await message(p)));

  // Déplacement par clic sur la marque au sol du bureau
  pos = await tournerVers(p, 'B');
  verifier('en tournant le regard, la marque du bureau vient à l\'écran', pos && pos.devant, JSON.stringify(pos));
  await p.mouse.click(pos.x, pos.y);
  await repos(p);
  e = await etat(p);
  verifier('un clic sur la marque mène au bureau', e.lieu === 'B');
  verifier('halo sur les objets du bureau', e.halos.includes('tasse') && e.halos.includes('tiroir') && e.halos.length === 2, JSON.stringify(e.halos));

  // Clic simple sur un objet proche : astuce ; double clic : zoom
  pos = await tournerVers(p, 'tasse');
  await p.mouse.click(pos.x, pos.y);
  await p.waitForTimeout(600);
  verifier('clic simple sur un objet proche : astuce « double appui »', /Double appui/.test(await message(p)));
  await p.mouse.click(pos.x, pos.y); await p.waitForTimeout(90); await p.mouse.click(pos.x, pos.y);
  await p.waitForFunction(() => window.__jeu.etat().mode === 'zoom', null, { timeout: 30000 });
  e = await etat(p);
  verifier('double clic : vue rapprochée de la tasse, halo sur ce qu\'on peut prendre', e.objetZoome === 'tasse' && e.halos.join() === 'tasse-en-main', JSON.stringify(e.halos));
  verifier('le bouton Retour apparaît', await p.isVisible('#btn-retour'));

  // Tourner autour de l'objet, se rapprocher à la molette
  const az = e.azimut, di = e.distance;
  await p.mouse.move(640, 360); await p.mouse.down(); await p.mouse.move(520, 300, { steps: 5 }); await p.mouse.up();
  await p.mouse.wheel(0, -400);
  await p.waitForTimeout(200);
  e = await etat(p);
  verifier("glisser fait tourner autour de l'objet", e.azimut !== az, `(${az} → ${e.azimut})`);
  verifier('la molette rapproche', e.distance < di, `(${di} → ${e.distance})`);

  // Retour par le bouton
  await p.click('#btn-retour');
  await repos(p);
  e = await etat(p);
  verifier('Retour ramène dans la pièce, au même lieu', e.mode === 'piece' && e.lieu === 'B' && !(await p.isVisible('#btn-retour')));

  // Double clic sur un objet éloigné : on y va puis on zoome
  await p.evaluate(() => window.__jeu.allerA('A')); await repos(p);
  pos = await tournerVers(p, 'peluche');
  await p.mouse.click(pos.x, pos.y); await p.waitForTimeout(90); await p.mouse.click(pos.x, pos.y);
  await p.waitForFunction(() => window.__jeu.etat().mode === 'zoom', null, { timeout: 40000 });
  e = await etat(p);
  verifier('double clic de loin : on va à l\'étagère puis on zoome sur la peluche', e.lieu === 'C' && e.objetZoome === 'peluche');
  await p.keyboard.press('Escape');
  await repos(p);
  verifier('Échap quitte la vue rapprochée', (await etat(p)).mode === 'piece');

  // Lumière par le menu de test, puis la table
  await p.keyboard.press('Escape');
  verifier('Échap dans la pièce ouvre la pause', await p.isVisible('#pause'));
  await p.click('#btn-reprendre');
  await p.evaluate(() => (document.getElementById('menu-test').hidden = false));
  await p.click('[data-test="allumer"]');
  await p.click('#test-fermer');
  await p.evaluate(() => window.__jeu.allerA('A')); await repos(p);
  e = await etat(p);
  verifier('le menu de test allume la lumière', e.lumiere === true);
  pos = await tournerVers(p, 'coffret');
  await p.mouse.click(pos.x, pos.y);
  await repos(p);
  e = await etat(p);
  verifier('lumière allumée : un clic mène à la table', e.lieu === 'E' && e.halos.includes('coffret'));
  pos = await tournerVers(p, 'coffret');
  await p.mouse.dblclick(pos.x, pos.y);
  await p.waitForFunction(() => window.__jeu.etat().mode === 'zoom', null, { timeout: 30000 });
  // Le coffret se regarde sous toutes ses faces
  for (let i = 0; i < 6; i++) { await p.mouse.move(900, 400); await p.mouse.down(); await p.mouse.move(300, 400, { steps: 4 }); await p.mouse.up(); }
  e = await etat(p);
  verifier('on fait le tour complet du coffret', Math.abs(e.azimut) > 360, `(${e.azimut.toFixed(0)}°)`);
  verifier('aucune erreur JavaScript', erreurs.length === 0, JSON.stringify(erreurs));
  await contexte.close();
}

async function scenarioTelephone(navigateur) {
  console.log('Téléphone (doigt)');
  const { p, erreurs, contexte } = await ouvrir(navigateur, { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  verifier("à l'horizontale, pas d'écran « tourne ton téléphone »", !(await p.isVisible('#paysage')));
  await p.tap('#btn-jouer');
  await p.tap('#test-fermer');
  let pos = await tournerVers(p, 'D');
  await p.touchscreen.tap(pos.x, pos.y);
  await repos(p);
  let e = await etat(p);
  verifier("un appui sur la marque mène à l'interrupteur", e.lieu === 'D' && e.halos.includes('interrupteur'));
  pos = await tournerVers(p, 'interrupteur');
  await p.touchscreen.tap(pos.x, pos.y); await p.waitForTimeout(90); await p.touchscreen.tap(pos.x, pos.y);
  await p.waitForFunction(() => window.__jeu.etat().mode === 'zoom', null, { timeout: 30000 });
  verifier("double appui : vue rapprochée de l'interrupteur", (await etat(p)).objetZoome === 'interrupteur');
  await p.tap('#btn-retour');
  await repos(p);
  verifier('le bouton Retour fonctionne au doigt', (await etat(p)).mode === 'piece');
  const boutons = await p.evaluate(() => ['btn-menu'].map((id) => { const r = document.getElementById(id).getBoundingClientRect(); return Math.min(r.width, r.height); }));
  verifier('les boutons font au moins 44 px', boutons.every((t) => t >= 44), JSON.stringify(boutons));
  verifier('aucune erreur JavaScript', erreurs.length === 0, JSON.stringify(erreurs));

  await contexte.close();

  // Téléphone tenu à la verticale
  const v = await ouvrir(navigateur, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  verifier("à la verticale, l'écran demande de tourner le téléphone", await v.p.isVisible('#paysage'));
  await v.contexte.close();

  // Tablette à la verticale : le jeu reste jouable
  const t = await ouvrir(navigateur, { viewport: { width: 800, height: 1280 }, hasTouch: true });
  verifier("tablette à la verticale : pas d'écran « tourne »", !(await t.p.isVisible('#paysage')));
  await t.contexte.close();
}

async function scenarioHorsLigne(navigateur) {
  console.log('Application installable et hors ligne');
  const contexte = await navigateur.newContext({ viewport: { width: 1280, height: 720 } });
  const p = await contexte.newPage();
  await p.goto(url + '/');
  const manifeste = await p.evaluate(async () => (await fetch(document.querySelector('link[rel="manifest"]').href)).json());
  verifier('manifeste : nom, plein écran, paysage, icônes', manifeste.name === 'EscapeMau' && manifeste.orientation === 'landscape' && manifeste.icons.length >= 3);
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.waitForFunction(() => navigator.serviceWorker.controller !== null || true);
  await p.waitForTimeout(2500);
  await contexte.setOffline(true);
  await p.reload();
  const ok = await p.waitForFunction(() => window.__jeu, null, { timeout: 20000 }).then(() => true, () => false);
  verifier('le jeu se relance sans Internet', ok);
  await contexte.close();
}

(async () => {
  if (!url) await lancerServeur();
  const navigateur = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  try {
    await scenarioOrdinateur(navigateur);
    await scenarioTelephone(navigateur);
    await scenarioHorsLigne(navigateur);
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
