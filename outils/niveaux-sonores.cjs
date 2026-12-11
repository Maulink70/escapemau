// Contrôle des sons sans les entendre : chaque bruitage est calculé hors temps réel
// (OfflineAudioContext) et on affiche sa crête, son niveau moyen et sa durée audible.
// Repères : une crête entre 0,15 et 0,55 ; en dessous de 0,05 le son ne s'entend presque pas.
// Usage : npm run build && npx vite preview --port 4173, puis
//         node outils/niveaux-sonores.cjs http://localhost:4173/
const { chromium } = require('playwright');
(async () => {
  const nav = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  const p = await (await nav.newContext({ serviceWorkers: 'block' })).newPage();
  await p.goto(process.argv[2]);
  await p.waitForFunction(() => window.__jeu);
  const noms = ['cran', 'declic', 'clac', 'tiroir', 'prise', 'range', 'pose', 'assemble', 'refus', 'cliquet', 'grincement', 'serrure', 'porte', 'lampe', 'note', 'reussite', 'succes', 'indice', 'pas'];
  const r = await p.evaluate(async (liste) => {
    const sons = window.__jeu.sons;
    const sortie = [];
    for (const nom of liste) {
      const off = new OfflineAudioContext(1, 44100 * 3, 44100);
      Object.defineProperty(off, 'state', { get: () => 'running' });
      const maitre = off.createGain();
      maitre.gain.value = 1.4;
      maitre.connect(off.destination);
      const tampon = off.createBuffer(1, 88200, 44100);
      const d = tampon.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      sons.ctx = off; sons.maitre = maitre; sons.tampon = tampon; sons.actif = true;
      sons.jouer(nom);
      const rendu = (await off.startRendering()).getChannelData(0);
      let crete = 0, somme = 0, audible = 0, dernier = 0;
      for (let i = 0; i < rendu.length; i++) { const v = Math.abs(rendu[i]); if (v > crete) crete = v; if (v > 0.01) { audible++; dernier = i; somme += v * v; } }
      sortie.push([nom, +crete.toFixed(3), audible ? +Math.sqrt(somme / audible).toFixed(3) : 0, Math.round((dernier / 44100) * 1000)]);
    }
    return sortie;
  }, noms);
  for (const [nom, crete, moyen, fin] of r) console.log(nom.padEnd(11), 'crête', String(crete).padEnd(6), 'moyen', String(moyen).padEnd(6), 'fin à', fin, 'ms');
  await nav.close();
})();
