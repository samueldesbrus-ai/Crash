/* NOYAU — données : constantes, tours, ennemis, niveaux, biomes, reliques. */
'use strict';
/* ============================================================
   Noyau — Tower Defense (version corrigée et rééquilibrée)
   - Rendu isométrique cohérent : tout est dessiné en pixels iso
     via tileToIso (chemin, décor, ennemis à taille lisible).
   - Caméra zoom + pan uniquement. La rotation libre a été retirée :
     elle inversait les sprites et cassait le tri de profondeur,
     pour aucun bénéfice de jeu sur une carte iso fixe.
   - Vagues déterministes (seed niveau+vague) : l'aperçu est exact.
   - Mort centralisée : toute source de dégâts donne or et kills.
   ============================================================ */
const TILE_W = 68, TILE_H = 34;
const ENEMY_PX = 47; // rayon ennemi en px = def.r * ENEMY_PX

const COL = {
  grassA:[78,128,62],
  pathBase:[138,102,62], pathLight:[168,128,82], pathDark:[96,70,42], pathEdge:[58,78,40],
  trunk:[88,64,42], leafDark:[48,86,42], leafMid:[72,116,52], leafHi:[108,152,76],
  rock:[128,122,112], rockHi:[172,166,154],
  outline:'#0a1218', gold:'#f4c454', goldHi:'#f8d878',
  heart:'#e05050', heartHi:'#f07878',
  olive:'#8aac5c', oliveHi:'#b8d488',
  rust:'#d07040', rustHi:'#e89868',
  teal:'#5ab8b0', tealHi:'#98e0d8',
  purple:'#a080d0', purpleHi:'#c8b0e8',
  cream:'#f0e8d0',
};
const rgb = c => `rgb(${c[0]},${c[1]},${c[2]})`;
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

const ENEMY_TYPES = {
  swarm:   { name:'Essaim', hp:16,  speed:2.6, reward:6,   color:'#7a8c3f', r:0.37, leak:1, shape:'sq',
             desc:'Petits et nombreux, en grappes serrées.', weak:'Dégâts de zone (Canon)' },
  fast:    { name:'Rapide', hp:22,  speed:3.4, reward:9,   color:'#9a6238', r:0.41, leak:1, shape:'tri',
             desc:'Très rapide, traverse les zones de tir en un éclair.', weak:'Cadence élevée, Gel' },
  armored: { name:'Blindé', hp:90, speed:1.5, reward:16,  color:'#6f7d8c', r:0.44, leak:2, armor:4, shape:'hex',
             desc:'Armure : chaque coup reçu est réduit de 4 points.', weak:'Gros dégâts, perforation, zone' },
  flying:  { name:'Volant', hp:44,  speed:2.3, reward:13,  color:'#6b5a8e', r:0.38, leak:1, flying:true, shape:'wing',
             desc:'Vole au-dessus du chemin. Canon et Gel ne peuvent pas le viser.', weak:'Archer, Sniper' },
  boss:    { name:'Boss',   hp:650, speed:1.05, reward:120, color:'#a83c2a', r:0.70, leak:5, armor:5, shape:'hex',
             desc:'Massif et blindé. Apparaît aux vagues 5 et 10. À 50 % de PV : rugissement et invocation d\'escorte. Coûte 5 vies s\'il passe.', weak:'DPS concentré + Gel' },
  healer:  { name:'Soigneur', hp:58, speed:1.65, reward:20, color:'#5fae7a', r:0.42, leak:1, shape:'moth',
             desc:'Papillon-lanterne : soigne périodiquement les alliés proches (jamais lui-même). Dès le niveau 2.', weak:'À tuer en premier (Sniper, Tesla)' },
  splitter:{ name:'Éclateur', hp:78, speed:1.55, reward:15, color:'#8a6ab8', r:0.48, leak:1, shape:'shroom',
             desc:'Champignon instable : à sa mort, il éclate en 3 petits rapides. Dès le niveau 3.', weak:'Canon, Tesla (zone/chaîne)' },
  mini:    { name:'Petit éclat', hp:18, speed:2.95, reward:3, color:'#b894d8', r:0.27, leak:1, shape:'mini',
             desc:'Petit rejeton d\'Éclateur, rapide mais fragile, peu d\'or.', weak:'Cadence, Gel, zone' },
  shielded:{ name:'Porte-bouclier', hp:115, speed:1.32, reward:24, color:'#4a7a9e', r:0.46, leak:2, armor:2, shield:48, shape:'turtle',
             desc:'Tortue-gardienne : bouclier régénérant qui absorbe les premiers dégâts, puis se reforme après 4 s sans dégât. Dès le niveau 4. Le poison traverse le bouclier.', weak:'Druide (poison), gros dégâts pour briser' },
};

const TOWERS = {
  archer: { name:'Archer', color:COL.olive, colorHi:COL.oliveHi, cost:40, range:3.2, damage:8, cooldown:0.55,
    desc:'Tour polyvalente et bon marché. Vise le sol et les volants.',
    paths:[
      { name:'Tireur d\'élite', tiers:[
        { cost:60, damageMult:1.8, cooldownMult:1.2, desc:'Dégâts ×1,8, cadence −17 %.' },
        { cost:120, damageMult:1.7, cooldownMult:1.15, pierceArmor:true, desc:'Dégâts ×1,7, ignore l\'armure. Anti-blindé.' } ] },
      { name:'Pluie de flèches', tiers:[
        { cost:55, multiShot:2, damageMult:0.8, desc:'2 flèches sur 2 cibles distinctes.' },
        { cost:110, multiShot:3, damageMult:0.85, desc:'3 flèches sur 3 cibles. Anti-essaim.' } ] }
    ] },
  cannon: { name:'Canon', color:COL.rust, colorHi:COL.rustHi, cost:70, range:2.7, damage:26, cooldown:1.3, area:1.15,
    desc:'Dégâts de zone. Ne peut pas viser les volants.',
    paths:[
      { name:'Artillerie lourde', tiers:[
        { cost:100, damageMult:1.6, areaMult:1.3, desc:'Dégâts ×1,6, rayon d\'explosion +30 %.' },
        { cost:180, damageMult:1.5, areaMult:1.25, desc:'Explosions dévastatrices, très large zone.' } ] },
      { name:'Mortier rapide', tiers:[
        { cost:85, cooldownMult:0.62, damageMult:0.85, desc:'Cadence +61 %, dégâts −15 %.' },
        { cost:155, cooldownMult:0.68, damageMult:0.9, desc:'Cadence très élevée, pluie d\'obus.' } ] }
    ] },
  frost: { name:'Gel', color:COL.teal, colorHi:COL.tealHi, cost:55, range:2.8, damage:5, cooldown:0.8, slowFactor:0.5, slowDur:1.6,
    desc:'Ralentit les ennemis au sol de 50 %. Ne vise pas les volants.',
    paths:[
      { name:'Givre profond', tiers:[
        { cost:75, slowMult:0.75, slowDurAdd:0.7, desc:'Ralentissement renforcé et prolongé.' },
        { cost:140, slowMult:0.7, slowDurAdd:0.9, desc:'Ennemis quasi figés (vitesse ×0,26).' } ] },
      { name:'Éclat de glace', tiers:[
        { cost:70, damageMult:2.4, desc:'Dégâts ×2,4. Le gel blesse aussi.' },
        { cost:130, damageMult:1.8, desc:'Dégâts ×1,8 supplémentaires + ralentissement.' } ] }
    ] },
  sniper: { name:'Sniper', color:COL.purple, colorHi:COL.purpleHi, cost:90, range:6.0, damage:52, cooldown:1.7,
    desc:'Très longue portée, gros dégâts. Vise aussi les volants.',
    paths:[
      { name:'Tir perforant', tiers:[
        { cost:120, damageMult:1.45, pierceArmor:true, desc:'Dégâts ×1,45, ignore l\'armure.' },
        { cost:200, damageMult:1.5, pierceArmor:true, desc:'Dégâts massifs, armure ignorée. Tue-boss.' } ] },
      { name:'Tir rapide', tiers:[
        { cost:110, cooldownMult:0.62, damageMult:0.9, desc:'Cadence +61 %, dégâts −10 %.' },
        { cost:190, cooldownMult:0.68, damageMult:0.95, desc:'Cadence très élevée à longue portée.' } ] }
    ] },
  tesla: { name:'Tesla', color:'#6ac8f0', colorHi:'#bfeaff', cost:80, range:3.0, damage:17, cooldown:1.0,
    chain:4, chainFalloff:0.72, chainRange:2.3, unlockLevel:1,
    desc:'Arbre mort à cristal conducteur : la foudre saute d\'ennemi en ennemi (4 cibles, dégâts décroissants). Vise sol et volants. Débloquée au niveau 2.',
    paths:[
      { name:'Orage en chaîne', tiers:[
        { cost:90, chainAdd:2, chainFalloffSet:0.82, desc:'+2 sauts (6 cibles), décroissance réduite (×0,82 par saut).' },
        { cost:160, chainAdd:2, damageMult:1.35, desc:'+2 sauts (8 cibles), dégâts ×1,35.' } ] },
      { name:'Foudre vive', tiers:[
        { cost:85, cooldownMult:0.62, damageMult:0.9, desc:'Cadence +61 %, dégâts −10 %.' },
        { cost:150, cooldownMult:0.68, stunDur:0.35, desc:'Cadence très élevée ; chaque éclair étourdit 0,35 s.' } ] }
    ] },
  druid: { name:'Druide', color:'#a8d84a', colorHi:'#d8f098', cost:65, range:2.9, damage:6, cooldown:0.9,
    poisonDps:8, poisonDur:3, poisonMax:3, unlockLevel:2,
    desc:'Souche à champignons : spores empoisonnées, dégâts sur la durée empilables (3 piles) et léger ralentissement. Traverse boucliers et armure. Ne vise pas les volants. Débloqué au niveau 3.',
    paths:[
      { name:'Venin profond', tiers:[
        { cost:80, poisonMult:1.7, poisonDurAdd:1, desc:'Poison ×1,7, durée +1 s.' },
        { cost:145, poisonMult:1.6, poisonMaxAdd:2, desc:'Poison ×1,6, jusqu\'à 5 piles.' } ] },
      { name:'Nuage de spores', tiers:[
        { cost:75, poisonArea:1.1, cooldownMult:0.85, desc:'Les spores éclaboussent les voisins (rayon 1,1).' },
        { cost:140, poisonArea:1.5, poisonMult:1.35, desc:'Grand nuage (rayon 1,5), poison ×1,35.' } ] }
    ] },
};

const LEVEL_NEWS = ['Nouveau : Météore, Gardien, relique', 'Nouveau : Tesla, Nova, Soigneur, météo', 'Nouveau : Druide, Bénédiction, Éclateur',
  'Nouveau : Porte-bouclier', 'Nouveau : ennemis élites', '', '', '', '', 'Le Noyau — Sans fin débloqué après',
  'Biome : Marais', 'Biome : Cimes enneigées', 'Biome : Terres volcaniques', 'Biome : Ruines anciennes', 'Final : Cœur du Noyau'];
const SPECIAL_TILES = {
  height: { name:'Hauteur', icon:'▲', desc:'+25 % de portée pour la tour posée dessus.' },
  grove:  { name:'Bosquet magique', icon:'✦', desc:'Cadence +20 % (recharge ×0,83).' },
  ruins:  { name:'Ruines', icon:'⌂', desc:'+25 % de dégâts.' },
};
const POWERS = {
  meteor:   { name:'Météore', unlockLevel:0, cooldown:45, damage:190, area:1.9, desc:'Tap le bouton, tap la carte : énorme explosion de zone après 0,8 s.' },
  nova:     { name:'Nova de gel', unlockLevel:1, cooldown:50, duration:3, desc:'Fige presque tous les ennemis à l\'écran pendant 3 s.' },
  blessing: { name:'Bénédiction de la forêt', unlockLevel:2, cooldown:55, duration:8, desc:'Surcharge : toutes les tours +50 % de dégâts et cadence ×1,54 pendant 8 s.' },
};

POWERS.hero = { name:'Onde du Gardien', unlockLevel:0, cooldown:18, damage:95, area:2.8,
  desc:'Le Gardien frappe le sol : dégâts et recul autour de lui, et les tours proches sont ralliées (+40 % dégâts, cadence +18 %) pendant 6 s.' };

/* ---------- Ultimes (palier 3 de chaque voie, niveau 4 de tour) ---------- */
const ULTIMATES = {
  archer:[{ id:'archer_execute', name:'Flèche du destin', cost:240, cooldown:9, damageMult:1.25,
             desc:'ULTIME Flèche du destin : tir périodique dévastateur, dégâts doublés sur une cible sous 35 % de PV.' },
          { id:'archer_rain', name:'Pluie de flèches', cost:230, cooldown:11, multiShot:3,
             desc:'ULTIME Pluie de flèches : déluge périodique sur la zone la plus dense à portée.' }],
  cannon:[{ id:'cannon_seismic', name:'Obus sismique', cost:300, cooldown:14, damageMult:1.3, areaMult:1.2,
             desc:'ULTIME Obus sismique : explosion périodique géante qui étourdit 1,2 s.' },
          { id:'cannon_barrage', name:'Barrage de mortiers', cost:270, cooldown:12, cooldownMult:0.9,
             desc:'ULTIME Barrage : 5 obus périodiques sur 5 ennemis à portée.' }],
  frost:[{ id:'frost_blizzard', name:'Blizzard éternel', cost:260, cooldown:0, slowMult:0.85,
             desc:'ULTIME Blizzard éternel : aura permanente, les ennemis à portée sont encore ralentis et rongés par le froid.' },
         { id:'frost_shatter', name:'Nova de glace', cost:250, cooldown:13, damageMult:1.4,
             desc:'ULTIME Nova de glace : vague périodique qui blesse et fige les ennemis à portée.' }],
  sniper:[{ id:'sniper_line', name:'Tir transperçant', cost:320, cooldown:10, damageMult:1.3, pierceArmor:true,
              desc:'ULTIME Tir transperçant : le tir traverse toute la ligne et blesse tout ce qui s\'y trouve.' },
          { id:'sniper_volley', name:'Salve du guetteur', cost:290, cooldown:11, cooldownMult:0.9,
              desc:'ULTIME Salve du guetteur : 5 tirs périodiques sur les ennemis les plus forts à portée.' }],
  tesla:[{ id:'tesla_storm', name:'Tempête du Noyau', cost:310, cooldown:15, damageMult:1.25, chainAdd:2,
             desc:'ULTIME Tempête du Noyau : la foudre frappe périodiquement jusqu\'à 6 ennemis partout sur la carte.' },
         { id:'tesla_emp', name:'Impulsion vive', cost:270, cooldown:12, stunDur:0.6,
             desc:'ULTIME Impulsion vive : onde périodique qui étourdit les ennemis à portée, éclairs étourdissants renforcés.' }],
  druid:[{ id:'druid_roots', name:'Arbre ancien', cost:280, cooldown:14, poisonMult:1.3,
             desc:'ULTIME Arbre ancien : des racines immobilisent périodiquement les ennemis à portée et les empoisonnent.' },
         { id:'druid_storm', name:'Tempête de spores', cost:260, cooldown:12, poisonArea:1.9,
             desc:'ULTIME Tempête de spores : nuage périodique qui empoisonne tous les ennemis à portée.' }],
};
for (const type of Object.keys(ULTIMATES))
  ULTIMATES[type].forEach((ult, i) => TOWERS[type].paths[i].tiers.push({ ...ult, ultimate: ult.id }));

/* ---------- Biomes, météo, reliques, défis, succès ---------- */
const BIOMES = {
  forest:{ name:'Forêt', icon:'♣', desc:'Le terrain familier du Noyau.' },
  swamp:{ name:'Marais', icon:'≈', desc:'Les zones d\'eau trouble ralentissent les ennemis au sol de 25 % ; le poison du Druide est renforcé de 40 %.' },
  snow:{ name:'Cimes enneigées', icon:'❄', desc:'Le Gel ralentit encore plus fort ; des rafales de vent freinent périodiquement les volants.' },
  volcano:{ name:'Terres volcaniques', icon:'♨', desc:'Des bouches de lave sur le chemin entrent en éruption ; les Canons font +25 % de dégâts.' },
  ruins:{ name:'Ruines anciennes', icon:'⌂', desc:'Les tuiles spéciales sont bien plus nombreuses (7).' },
  core:{ name:'Cœur du Noyau', icon:'◆', desc:'Le cristal pulse au centre. Double boss final, dont un géant à phases.' },
};
const WEATHERS = {
  calm:{ name:'Calme', icon:'○', desc:'Aucun effet.' },
  rain:{ name:'Pluie battante', icon:'☂', desc:'Tesla +40 % de dégâts (l\'eau conduit la foudre).' },
  wind:{ name:'Vent portant', icon:'≋', desc:'Archer et Sniper : +0,6 portée et +15 % de dégâts ; les volants avancent 10 % plus vite.' },
  fog:{ name:'Brouillard', icon:'☁', desc:'Portées des tours −15 %, mais butin +30 %.' },
  moon:{ name:'Pleine lune', icon:'☾', desc:'Ennemis +15 % de vitesse, butin +40 %.' },
};
function getWeather(levelIdx, waveIdx) {
  if (levelIdx === 0) return 'calm'; // niveau 1 accueillant, sans météo
  const rng = mulberry32(41000 + levelIdx * 1013 + waveIdx * 271);
  const roll = rng();
  return roll < 0.34 ? 'calm' : roll < 0.52 ? 'rain' : roll < 0.68 ? 'wind' : roll < 0.84 ? 'fog' : 'moon';
}
const ELITE_TRAITS = {
  regen:{ name:'Régénération', desc:'récupère ses PV' },
  speed:{ name:'Vélocité', desc:'+35 % de vitesse' },
  armor:{ name:'Cuirasse', desc:'armure renforcée' },
  frostImmune:{ name:'Sang froid', desc:'immunisé au gel' },
  poisonImmune:{ name:'Sang pur', desc:'immunisé au poison' },
};
const RELICS = [
  { id:'purse', icon:'●', name:'Bourse du voyageur', desc:'+180 or de départ, mais −3 vies.' },
  { id:'stoneheart', icon:'♥', name:'Cœur de pierre', desc:'+6 vies, mais −80 or de départ.' },
  { id:'merchant', icon:'⚒', name:'Marchand d\'armes', desc:'Tours et améliorations −20 %, mais ennemis +12 % de vitesse.' },
  { id:'library', icon:'▦', name:'Bibliothèque des dons', desc:'Draft : 4 cartes au lieu de 3, mais pouvoirs +30 % de recharge.' },
  { id:'hourglass', icon:'⧗', name:'Sablier du Noyau', desc:'Pouvoirs −35 % de recharge, mais vagues +20 % d\'ennemis.' },
  { id:'magnet', icon:'◆', name:'Aimant à or', desc:'Butin +35 %, mais tours et améliorations +10 % de prix.' },
  { id:'guardian', icon:'♞', name:'Éveil du Gardien', desc:'Gardien +60 % de dégâts, capacité −40 % de recharge, mais −2 vies.' },
  { id:'forge', icon:'✸', name:'Forge des ultimes', desc:'Ultimes −35 % de recharge, améliorations −15 %, mais ennemis +8 % de PV.' },
  { id:'mist', icon:'☁', name:'Brume bienveillante', desc:'Ennemis −10 % de vitesse, mais butin −15 %.' },
  { id:'pact', icon:'☠', name:'Pacte du Noyau', desc:'Tours +25 % de dégâts, mais ennemis +15 % de PV et −2 vies.' },
];
function getRelicChoices(levelIdx) {
  const rng = mulberry32(52000 + levelIdx * 1741);
  const pool = [...RELICS], choices = [];
  while (choices.length < 3 && pool.length) choices.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  return choices;
}
const CHALLENGES = [
  { id:'no_power', icon:'☄', name:'Sans pouvoir', desc:'Terminer sans Météore, Nova ni Bénédiction (le Gardien reste autorisé).' },
  { id:'no_sell', icon:'↩', name:'Sans vendre', desc:'Terminer sans vendre aucune tour.' },
  { id:'max6', icon:'▦', name:'Six tours max', desc:'Terminer avec au plus 6 tours posées en même temps.' },
  { id:'no_leak', icon:'♥', name:'Sans fuite', desc:'Terminer sans perdre une seule vie.' },
];
function getChallenge(levelIdx) { return levelIdx >= 15 ? null : CHALLENGES[levelIdx % CHALLENGES.length]; }
const ACHIEVEMENTS = [
  { id:'first_win', icon:'★', name:'Premier rempart', desc:'Gagner un niveau.' },
  { id:'flawless', icon:'★★★', name:'Rempart intact', desc:'Gagner un niveau avec 3 étoiles.' },
  { id:'perfect_wave', icon:'✦', name:'Vague parfaite', desc:'Repousser une vague sans aucune fuite.' },
  { id:'boss_slayer', icon:'♛', name:'Tue-boss', desc:'Éliminer un boss.' },
  { id:'elite_hunter', icon:'♞', name:'Chasseur d\'élites', desc:'Éliminer 25 ennemis élites (total).' },
  { id:'kills_1000', icon:'⚔', name:'Mille chutes', desc:'1 000 éliminations au total.' },
  { id:'combo_20', icon:'»', name:'Combo ×20', desc:'Enchaîner 20 éliminations rapprochées.' },
  { id:'hero_5', icon:'♟', name:'Gardien aguerri', desc:'Amener le Gardien au niveau 5 dans une partie.' },
  { id:'all_ultimates', icon:'✸', name:'Les douze ultimes', desc:'Déclencher les 12 ultimes différents (total).' },
  { id:'six_towers', icon:'▦', name:'Orchestre complet', desc:'Avoir les 6 types de tours en même temps.' },
  { id:'challenge_done', icon:'◆', name:'Défi relevé', desc:'Réussir le défi optionnel d\'un niveau.' },
  { id:'relic_win', icon:'●', name:'Porteur de relique', desc:'Gagner un niveau avec une relique.' },
  { id:'endless_20', icon:'∞', name:'Sans fin, vague 20', desc:'Atteindre la vague 20 en mode Sans fin.' },
  { id:'campaign', icon:'◆', name:'Cœur sauvé', desc:'Terminer le niveau 15, Cœur du Noyau.' },
  { id:'rich', icon:'◆', name:'Trésor de guerre', desc:'Gagner 10 000 or au total.' },
];

const LEVELS = [
  { name:'Vallée', cols:14, rows:10, startGold:260, lives:20, hpm:1.0,
    path:[[0,5],[4,5],[4,2],[10,2],[10,7],[13,7]],
    decor:[{type:'tree',x:2,y:2},{type:'tree',x:6,y:5},{type:'rock',x:8,y:4},{type:'tree',x:12,y:4},{type:'bush',x:3,y:8},{type:'tree',x:8,y:8}] },
  { name:'Fourche', cols:14, rows:10, startGold:280, lives:20, hpm:1.1,
    path:[[0,3],[5,3],[7,5],[9,7],[13,7]], path2:[[0,7],[5,7],[7,5],[9,3],[13,3]],
    decor:[{type:'tree',x:3,y:5},{type:'rock',x:7,y:2},{type:'tree',x:10,y:5},{type:'bush',x:11,y:8}] },
  { name:'Détour', cols:14, rows:10, startGold:300, lives:20, hpm:1.2,
    path:[[0,5],[3,2],[7,2],[10,5],[7,8],[3,7],[13,8]],
    decor:[{type:'tree',x:5,y:5},{type:'rock',x:9,y:3},{type:'tree',x:11,y:7},{type:'bush',x:2,y:3}] },
  { name:'Goulot', cols:14, rows:10, startGold:320, lives:20, hpm:1.32,
    path:[[0,2],[6,2],[7,5],[7,8],[13,8]],
    decor:[{type:'rock',x:4,y:5},{type:'tree',x:9,y:5},{type:'rock',x:9,y:2},{type:'tree',x:3,y:8}] },
  { name:'Île', cols:15, rows:11, startGold:340, lives:20, hpm:1.4,
    path:[[0,5],[4,2],[10,2],[14,5]], path2:[[0,5],[4,8],[10,8],[14,5]],
    decor:[{type:'tree',x:7,y:5},{type:'rock',x:8,y:3},{type:'bush',x:6,y:6}] },
  { name:'Serpent', cols:15, rows:11, startGold:370, lives:20, hpm:1.57,
    path:[[0,3],[3,8],[6,2],[9,8],[12,3],[14,7]],
    decor:[{type:'tree',x:4,y:5},{type:'rock',x:7,y:5},{type:'tree',x:10,y:5},{type:'bush',x:12,y:9}] },
  { name:'Citadelle', cols:15, rows:11, startGold:440, lives:20, hpm:1.5,
    path:[[0,5],[3,2],[7,2],[11,2],[14,5]], path2:[[0,5],[3,8],[7,8],[11,8],[14,5]],
    decor:[{type:'tree',x:7,y:5},{type:'rock',x:5,y:5},{type:'rock',x:9,y:5}] },
  { name:'Canyon', cols:15, rows:11, startGold:430, lives:20, hpm:1.84,
    path:[[0,4],[5,4],[7,6],[9,6],[14,6]],
    decor:[{type:'rock',x:3,y:7},{type:'rock',x:6,y:2},{type:'tree',x:11,y:3},{type:'bush',x:10,y:9}] },
  { name:'Bastion', cols:15, rows:11, startGold:460, lives:20, hpm:1.98,
    path:[[0,2],[4,5],[7,2],[10,5],[14,2]], path2:[[0,9],[4,5],[7,9],[10,5],[14,9]],
    decor:[{type:'tree',x:7,y:5},{type:'rock',x:5,y:7},{type:'rock',x:9,y:7}] },
  { name:'Noyau', cols:16, rows:12, startGold:520, lives:15, hpm:2.05,
    path:[[0,6],[4,2],[8,6],[12,10],[15,6]], path2:[[0,2],[5,6],[10,2],[15,6]],
    decor:[{type:'tree',x:3,y:10},{type:'rock',x:13,y:3},{type:'tree',x:7,y:10},{type:'bush',x:9,y:3},{type:'tree',x:12,y:6}] },
  { name:'Marais aux lucioles', biome:'swamp', cols:15, rows:11, startGold:580, lives:20, hpm:2.62,
    path:[[0,3],[4,3],[4,8],[9,8],[9,3],[14,5]],
    decor:[{type:'pool',x:2,y:7},{type:'pool',x:7,y:5},{type:'tree',x:12,y:8},{type:'bush',x:6,y:1},{type:'pool',x:12,y:2}] },
  { name:'Cimes enneigées', biome:'snow', cols:15, rows:11, startGold:610, lives:20, hpm:2.56,
    path:[[0,8],[4,8],[6,4],[9,7],[11,3],[14,3]], path2:[[0,2],[5,2],[7,6],[10,9],[14,8]],
    decor:[{type:'pine',x:3,y:5},{type:'rock',x:8,y:2},{type:'pine',x:12,y:6},{type:'rock',x:6,y:9}] },
  { name:'Terres volcaniques', biome:'volcano', cols:15, rows:11, startGold:640, lives:20, hpm:2.82,
    path:[[0,5],[3,2],[7,5],[10,2],[12,7],[14,7]],
    decor:[{type:'lava',x:5,y:8},{type:'rock',x:2,y:8},{type:'lava',x:11,y:4},{type:'rock',x:8,y:8},{type:'lava',x:13,y:2}] },
  { name:'Ruines anciennes', biome:'ruins', cols:16, rows:11, startGold:670, lives:20, hpm:2.98,
    path:[[0,2],[5,2],[5,8],[10,8],[10,3],[15,3]], path2:[[0,8],[4,5],[8,5],[12,8],[15,8]],
    decor:[{type:'pillar',x:3,y:5},{type:'pillar',x:8,y:2},{type:'rock',x:13,y:6},{type:'pillar',x:7,y:9}] },
  { name:'Cœur du Noyau', biome:'core', cols:16, rows:12, startGold:720, lives:15, hpm:3.24,
    path:[[0,3],[4,3],[6,7],[10,4],[12,8],[15,6]], path2:[[0,9],[4,9],[7,5],[11,9],[15,6]],
    decor:[{type:'crystal',x:8,y:7},{type:'rock',x:3,y:6},{type:'crystal',x:13,y:3},{type:'tree',x:6,y:10},{type:'crystal',x:11,y:6}] },
  { name:'Sans fin', biome:'core', endless:true, cols:15, rows:11, startGold:680, lives:20, hpm:2.3,
    path:[[0,3],[5,3],[7,6],[10,8],[14,8]], path2:[[0,8],[4,8],[7,5],[11,3],[14,3]],
    decor:[{type:'crystal',x:7,y:8},{type:'tree',x:3,y:5},{type:'rock',x:11,y:6},{type:'crystal',x:12,y:9}] },
];
const ENDLESS_IDX = 15;
/* ACTION DIRECTE : chaque niveau devient une arène plus grande que
   l'écran (origine +8/+8). L'ancien tracé est décalé de +4 : ses
   départs deviennent les portes d'apparition, son décor est conservé,
   le Noyau-cristal trône au centre. Les ennemis ne suivent plus le
   chemin : steering libre (voir js/action.js). */
LEVELS.forEach((lv, idx) => {
  // Économie arène : les niveaux avancés ont 3-4 portes, on finance
  // l'anneau de soutien dès la première construction.
  if (idx >= 10) { lv.startGold += 170; lv.lives += 5; }
  else if (idx >= 5) lv.startGold += 70;
  lv.origCols = lv.cols; lv.origRows = lv.rows;
  lv.cols += 8; lv.rows += 8;
  const shift = pts => pts.map(([x, y]) => [x + 4, y + 4]);
  lv.path = shift(lv.path);
  if (lv.path2) lv.path2 = shift(lv.path2);
  lv.decor = (lv.decor || []).map(d => ({ ...d, x: d.x + 4, y: d.y + 4 }));
  lv.core = { x: (lv.cols - 1) / 2, y: (lv.rows - 1) / 2 };
});
function levelBiome(idx) { return (LEVELS[idx] && LEVELS[idx].biome) || 'forest'; }
function isEndless() { return state.levelIdx === ENDLESS_IDX; }
function maxWave() { return isEndless() ? Infinity : 10; }

/* ---------- RNG déterministe ---------- */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash(x, y) { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); }

