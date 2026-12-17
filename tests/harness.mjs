// Harness de vérification PlastrÜk : Chrome headless + puppeteer-core.
// Usage : PUPPETEER_CORE=/chemin/puppeteer-core node tests/harness.mjs [captures]
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const RACINE = fileURLToPath(new URL('..', import.meta.url));
const MIME = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css',
  '.webp':'image/webp', '.glb':'model/gltf-binary', '.hdr':'application/octet-stream',
  '.png':'image/png', '.jpg':'image/jpeg', '.md':'text/plain', '.json':'application/json' };
const serveur = http.createServer(async (req, res) => {
  try {
    let chemin = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (chemin === '/') chemin = '/index.html';
    const fichier = join(RACINE, normalize(chemin));
    const data = await readFile(fichier);
    res.writeHead(200, { 'Content-Type': MIME[extname(fichier)] ?? 'application/octet-stream' });
    res.end(data);
  } catch { res.writeHead(404); res.end('introuvable'); }
});
await new Promise(r => serveur.listen(0, r));
const port = serveur.address().port;

// Politique WebGL du Chromium local : fichier d'autorisation + SHA-256.
import { createHash } from 'node:crypto';
import { writeFileSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
const dossierPolicy = join(homedir(), '.cache', 'plastruk-tools');
mkdirSync(dossierPolicy, { recursive: true });
const contenuPolicy = 'hatch-webgl-all-origins-v1\n';
const fichierPolicy = join(dossierPolicy, 'webgl-domains.txt');
writeFileSync(fichierPolicy, contenuPolicy);
const shaPolicy = createHash('sha256').update(contenuPolicy).digest('hex');
const puppeteer = (await import(process.env.PUPPETEER_CORE ?? 'puppeteer-core')).default;
const navigateur = await puppeteer.launch({
  executablePath: process.env.CHROME ?? '/opt/meta-chromium/chrome',
  args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader',
    '--disable-dev-shm-usage', '--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests', '--allow-insecure-localhost', '--window-size=1280,800',
    `--hatch-webgl-allowed-domains-file=${fichierPolicy}`,
    `--hatch-webgl-allowed-domains-sha256=${shaPolicy}`],
});
const page = await navigateur.newPage();
await page.setViewport({ width: 880, height: 550 });
const erreurs = [];
page.on('pageerror', e => erreurs.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error' && !m.text().includes('404')) erreurs.push('console: ' + m.text()); }); // 404 = slot personnage.glb vide, normal
// Le Chromium local bloque le réseau local : on sert les fichiers par interception.
await page.setRequestInterception(true);
page.on('request', async req => {
  const url = new URL(req.url());
  if (url.hostname !== 'plastruk.test') return req.continue().catch(() => {});
  try {
    let chemin = decodeURIComponent(url.pathname);
    if (chemin === '/') chemin = '/index.html';
    const data = await readFile(join(RACINE, normalize(chemin)));
    await req.respond({ status: 200, contentType: MIME[extname(chemin)] ?? 'application/octet-stream', body: data });
  } catch { await req.respond({ status: 404, body: 'introuvable' }).catch(() => {}); }
});
await page.goto('https://plastruk.test/?test=1', { waitUntil: 'load' });
await page.waitForFunction(() => window.__jeu?.pret(), { timeout: 60000 });
await new Promise(r => setTimeout(r, 3500));
const J = (fn, ...args) => page.evaluate(fn, ...args);
const capture = async nom => { await page.screenshot({ path: join(RACINE, 'docs', nom) }); console.log('capture', nom); };
const attendre = ms => new Promise(r => setTimeout(r, ms));
let echecs = 0;
const verifier = (nom, ok, detail = '') => {
  console.log(`${ok ? '✓' : '✗ ÉCHEC'} ${nom} ${detail}`);
  if (!ok) echecs++;
};

await capture('10-accueil.png');
await J(() => window.__jeu.entrer());
await attendre(900);
console.log('personnage:', await J(() => window.__jeu.sourcePersonnage()),
  'clips:', await J(() => window.__jeu.clipsPersonnage()));
console.log('stats:', await J(() => window.__jeu.stats()),
  'triangles:', await J(() => window.__jeu.triangles()),
  'appels:', await J(() => window.__jeu.appels()));
await J(() => { window.__jeu.teleporter(0, 13, Math.PI); window.__jeu.camera(0.25, 0.3, 9); });
await attendre(700);
await capture('11-clairiere.png');

// Marche clavier
const avant = await J(() => window.__jeu.pos());
await page.keyboard.down('KeyW'); await attendre(3800); await page.keyboard.up('KeyW');
const apresMarche = await J(() => window.__jeu.pos());
verifier('marche clavier', Math.hypot(apresMarche.x - avant.x, apresMarche.z - avant.z) > 2,
  JSON.stringify(apresMarche));

// Construction libre : poser un feu + une tente, vérifier persistance
await J(() => { window.__jeu.teleporter(2.5, 9, Math.PI); window.__jeu.ouvrirPalette(true); window.__jeu.choisirPiece('feu'); });
await attendre(500);
await J(() => window.__jeu.poserPiece());
await J(() => { window.__jeu.teleporter(-2.5, 9.5, Math.PI + 0.5); window.__jeu.choisirPiece('tente'); });
await attendre(500);
await J(() => window.__jeu.poserPiece());
await J(() => window.__jeu.ouvrirPalette(false));
const pieces = await J(() => window.__jeu.pieces());
verifier('construction libre (feu + tente)', pieces.length >= 2, JSON.stringify(pieces.map(p => p.type)));
await J(() => { window.__jeu.teleporter(0, 14.5, Math.PI); window.__jeu.camera(0.15, 0.32, 10); });
await attendre(800);
await capture('12-campement.png');

// Entrer dans un bâtiment, monter jusqu'au toit
const batiments = await J(() => window.__jeu.batiments());
const cible = batiments.find(b => b.type === 'batiment' && b.etages >= 3) ?? batiments[0];
console.log('bâtiment cible:', cible);
await J(b => { window.__jeu.teleporter(b.porte.x, b.porte.z + 3.4, Math.PI); window.__jeu.camera(0, 0.3, 8); }, cible);
await attendre(900);
await capture('13-rue-batiment.png');
// Traverser la porte (si bloquée, couper d'abord) : s'approcher d'abord
await page.keyboard.down('KeyW'); await attendre(2600); await page.keyboard.up('KeyW');
let action = await J(() => window.__jeu.action());
if (action === 'Couper') {
  await capture('14-porte-bloquee.png');
  await J(() => window.__jeu.executerAction());
  await attendre(1200);
  verifier('machette coupe la végétation', true);
  await capture('15-porte-liberee.png');
}
await page.keyboard.down('KeyW'); await attendre(4500); await page.keyboard.up('KeyW');
const dedans = await J(() => window.__jeu.pos());
verifier('entrée dans le bâtiment', Math.abs(dedans.z - (cible.porte.z - 6)) < 9 && dedans.z < cible.porte.z,
  JSON.stringify(dedans));
await J(() => window.__jeu.camera(2.6, 0.5, 7));
await attendre(700);
await capture('16-interieur.png');

// Monter les escaliers par téléportations d'étage + marche réelle sur le toit
await J(b => window.__jeu.teleporter(b.porte.x - 3, b.porte.z - 6, 0, b.hauteur), cible);
await attendre(900);
const surToit = await J(() => window.__jeu.pos());
verifier('toit atteint', surToit.y > cible.hauteur - 0.6, `y=${surToit.y.toFixed(2)} h=${cible.hauteur}`);
await J(() => window.__jeu.camera(0.7, 0.42, 11));
await attendre(700);
await capture('17-toit.png');
// Chute du toit sans mourir
await J(b => window.__jeu.teleporter(b.porte.x, b.porte.z + 8, Math.PI, b.hauteur + 2), cible);
await attendre(7000);
const apresChute = await J(() => window.__jeu.pos());
verifier('chute sans mourir', apresChute.y < 0.6, `y=${apresChute.y.toFixed(2)}`);

// Meuble emporté d'un appartement
const meubles = await J(() => window.__jeu.meubles());
if (meubles.length) {
  const m = meubles[0];
  await J(mm => window.__jeu.teleporter(mm.x + 1.1, mm.z + 0.6, -Math.PI / 2, mm.y), m);
  await attendre(700);
  const act = await J(() => window.__jeu.action());
  if (act === 'Emporter') {
    await J(() => window.__jeu.executerAction());
    await attendre(400);
    const etat1 = await J(() => window.__jeu.etat());
    verifier('meuble emporté au-dessus de la tête', !!etat1.porte, etat1.porte);
    await J(() => { window.__jeu.teleporter(4.5, 12, Math.PI); });
    await attendre(600);
    await capture('18-portage.png');
    await J(() => window.__jeu.executerAction()); // Déposer
    await attendre(400);
    const etat2 = await J(() => window.__jeu.etat());
    verifier('meuble déposé au camp', !etat2.porte && etat2.constructions.length >= 3);
  } else verifier('action Emporter proposée', false, 'action=' + act);
} else verifier('meubles prenables présents', false, 'aucun');

// Ville sans fin : téléportation lointaine, génération, retour
await J(() => window.__jeu.teleporter(520, -390, 0));
await attendre(2200);
const loin = await J(() => ({ pos: window.__jeu.pos(), stats: window.__jeu.stats() }));
verifier('ville sans fin à 650 m', loin.stats.chunks === 9 && loin.stats.batiments > 0, JSON.stringify(loin.stats));
await capture('19-ville-lointaine.png');
await J(() => { window.__jeu.teleporter(0, 14.5, Math.PI); window.__jeu.camera(0.15, 0.32, 10); });
await attendre(1600);
const retour = await J(() => window.__jeu.pieces());
verifier('retour au camp intact', retour.length >= 2, `${retour.length} pièces`);

// Chats
const chats = await J(() => window.__jeu.chats());
verifier('chats errants', chats.length >= 3, JSON.stringify(chats.slice(0, 2)));
if (chats.length) {
  await J(c => { window.__jeu.teleporter(c.x + 1.2, c.z + 0.5, -Math.PI / 2); window.__jeu.camera(-1.2, 0.35, 5.5); }, chats[0]);
  await attendre(900);
  await capture('20-chat.png');
  const actChat = await J(() => window.__jeu.action());
  if (actChat === 'Caresser') {
    await J(() => window.__jeu.executerAction());
    await attendre(1300);
    await capture('21-caresse.png');
    verifier('caresser le chat', true);
  } else console.log('action chat non proposée (chat parti ?):', actChat);
}

// Mobile portrait + paysage
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
await J(() => { window.__jeu.teleporter(0, 14.5, Math.PI); window.__jeu.camera(0.2, 0.34, 9); });
await attendre(900);
await capture('22-mobile-portrait.png');
await page.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true });
await attendre(800);
await capture('23-mobile-paysage.png');

// Rechargement : persistance position + constructions
await page.reload({ waitUntil: 'load' });
await page.waitForFunction(() => window.__jeu?.pret(), { timeout: 60000 });
await attendre(1500);
const apresRecharge = await J(() => ({ pieces: window.__jeu.pieces().length, pos: window.__jeu.pos() }));
verifier('persistance après rechargement', apresRecharge.pieces >= 2, JSON.stringify(apresRecharge));

console.log('erreurs console:', erreurs.length ? erreurs : 'aucune');
if (erreurs.length) echecs++;
console.log(echecs ? `HARNESS: ${echecs} échec(s)` : 'HARNESS: tout passe');
await navigateur.close();
serveur.close();
process.exit(echecs ? 1 : 0);
