// Contrôle des sons sans les entendre : chaque bruitage est calculé hors temps réel
// (OfflineAudioContext) et on affiche sa crête, son niveau moyen et sa durée audible.
// Repères : une crête entre 0,15 et 0,55 ; en dessous de 0,05 le son ne s'entend presque pas.
// La musique de fond est calculée de la même façon sur une boucle entière (huit accords,
// 64 secondes) ; elle doit rester nettement sous les bruitages (crête sous 0,25, niveau moyen sous 0,05).
// Usage : npm run build && npx vite preview --port 4173, puis
//         node outils/niveaux-sonores.cjs http://localhost:4173/ [musique.wav]
// Avec un nom de fichier, la musique calculée est aussi écrite en WAV, pour l'écouter.
const fs = require('fs');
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

  // La musique : une boucle entière, puis la queue du dernier accord.
  const m = await p.evaluate(async () => {
    const sons = window.__jeu.sons;
    const duree = 72;
    const off = new OfflineAudioContext(1, 44100 * duree, 44100);
    Object.defineProperty(off, 'state', { get: () => 'running' });
    const maitre = off.createGain();
    maitre.gain.value = 1.4;
    maitre.connect(off.destination);
    sons.ctx = off; sons.maitre = maitre; sons.actif = true;
    sons.ambianceMontee = false; sons.voixAmbiance = null; sons.echo = null;
    sons.ambianceVoulue = true;
    sons.reglerAmbiance();
    for (let n = 0; n < 8; n++) sons.ecrireMesure(0.2 + n * 8, n);
    sons.ambianceVoulue = false;
    const rendu = (await off.startRendering()).getChannelData(0);
    let crete = 0, somme = 0;
    const parTranche = [];
    for (let s = 0; s < duree; s += 8) {
      let c = 0;
      for (let i = s * 44100; i < Math.min(rendu.length, (s + 8) * 44100); i++) { const v = Math.abs(rendu[i]); if (v > c) c = v; }
      parTranche.push(+c.toFixed(3));
    }
    for (let i = 0; i < rendu.length; i++) { const v = Math.abs(rendu[i]); if (v > crete) crete = v; somme += v * v; }
    // Fichier WAV 16 bits, renvoyé en base64.
    const octets = new Uint8Array(44 + rendu.length * 2);
    const vue = new DataView(octets.buffer);
    const ecrire = (o, t) => { for (let i = 0; i < t.length; i++) vue.setUint8(o + i, t.charCodeAt(i)); };
    ecrire(0, 'RIFF'); vue.setUint32(4, 36 + rendu.length * 2, true); ecrire(8, 'WAVEfmt ');
    vue.setUint32(16, 16, true); vue.setUint16(20, 1, true); vue.setUint16(22, 1, true);
    vue.setUint32(24, 44100, true); vue.setUint32(28, 88200, true); vue.setUint16(32, 2, true); vue.setUint16(34, 16, true);
    ecrire(36, 'data'); vue.setUint32(40, rendu.length * 2, true);
    for (let i = 0; i < rendu.length; i++) vue.setInt16(44 + i * 2, Math.max(-1, Math.min(1, rendu[i])) * 32767, true);
    let binaire = '';
    for (let i = 0; i < octets.length; i += 0x8000) binaire += String.fromCharCode.apply(null, octets.subarray(i, i + 0x8000));
    return { crete: +crete.toFixed(3), moyen: +Math.sqrt(somme / rendu.length).toFixed(3), parTranche, wav: btoa(binaire) };
  });
  console.log('musique'.padEnd(11), 'crête', String(m.crete).padEnd(6), 'moyen', String(m.moyen).padEnd(6), 'crête par accord', m.parTranche.join(' '));
  if (process.argv[3]) {
    fs.writeFileSync(process.argv[3], Buffer.from(m.wav, 'base64'));
    console.log('musique écrite dans', process.argv[3]);
  }
  await nav.close();
})();
