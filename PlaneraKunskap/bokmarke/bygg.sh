#!/usr/bin/env bash
# Komprimerar insamlare.js till insamlare.min.js, som bokmärket byggs av.
# Kör efter varje ändring i insamlare.js:  bash bygg.sh
set -euo pipefail
cd "$(dirname "$0")"
npx --yes esbuild@0.25 insamlare.js --minify --legal-comments=none --outfile=insamlare.min.js
# Bokmärkets adress. Allt som inte är bokstäver, siffror eller tecken som alltid är
# giltiga i en adress procentkodas, så att Chrome inte ändrar något när den sparas.
# Samma kodning finns i ../bokmarke.html.
node -e "
const fs = require('fs');
const kod = fs.readFileSync('insamlare.min.js', 'utf8').trim();
const url = 'javascript:' + kod.replace(/[^A-Za-z0-9_.!~*'()=,;:\/?@&+\$-]/g, encodeURIComponent);
fs.writeFileSync('bokmarke-url.txt', url + '\n');
console.log('Klart: bokmarke-url.txt (' + url.length + ' tecken)');
// Chromes bokmärken kapas vid 10 000 tecken. Lämna marginal.
if (url.length > 9000) { console.error('FÖR LÅNGT! Chrome kapar bokmärken vid 10 000 tecken. Korta koden.'); process.exit(1); }
"
