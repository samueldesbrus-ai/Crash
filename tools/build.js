#!/usr/bin/env node
/* NOYAU — build sans dépendance : produit dist/noyau.html, fichier unique
   (CSS + JS inlinés) pour l'espace Muse ou un partage simple.
   Usage : node tools/build.js */
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

html = html.replace(/<link rel="stylesheet" href="([^"]+)">/, (m, href) =>
  '<style>\n' + fs.readFileSync(path.join(root, href), 'utf8') + '</style>');

const scripts = [];
html = html.replace(/<script src="([^"]+)"><\/script>\n?/g, (m, src) => {
  scripts.push(fs.readFileSync(path.join(root, src), 'utf8'));
  return '';
});
const bundle = scripts.join('\n');
if (bundle.includes('</script>')) throw new Error('</script> dans le JS : build interrompu');
html = html.replace('</body>', '<script>\n' + bundle + '\n</script>\n</body>');

fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
const out = path.join(root, 'dist', 'noyau.html');
fs.writeFileSync(out, html);
console.log('dist/noyau.html :', html.length, 'octets,', scripts.length, 'modules inlinés');
