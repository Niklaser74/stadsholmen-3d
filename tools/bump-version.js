// Sätter en ny versionsparameter (?v=...) på alla skript i index.html, så att webbläsare
// hämtar nya filer efter en publicering i stället för att blanda gamla och nya ur cachen.
// Kör före commit när något i js/ har ändrats:  node tools/bump-version.js
const fs = require('fs');
const path = require('path');
const file = path.join(__dirname, '..', 'index.html');
const d = new Date(), p = n => String(n).padStart(2, '0');
const v = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}`;
const src = fs.readFileSync(file, 'utf8');
let n = 0;
const out = src.replace(/(<script src="js\/[\w-]+\.js)(\?v=[\w.-]*)?"/g, (m, a) => { n++; return `${a}?v=${v}"`; });
fs.writeFileSync(file, out);
console.log(`index.html: ${n} skript fick ?v=${v}`);
