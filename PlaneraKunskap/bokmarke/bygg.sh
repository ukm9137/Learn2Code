#!/usr/bin/env bash
# Komprimerar insamlare.js till insamlare.min.js, som bokmärket byggs av.
# Kör efter varje ändring i insamlare.js:  bash bygg.sh
set -euo pipefail
cd "$(dirname "$0")"
npx --yes esbuild@0.25 insamlare.js --minify --legal-comments=none --outfile=insamlare.min.js
# Bokmärkets adress: hela koden procentkodad, så att Chrome inte ändrar något när den sparas
node -e "const fs=require('fs');fs.writeFileSync('bokmarke-url.txt','javascript:'+encodeURIComponent(fs.readFileSync('insamlare.min.js','utf8').trim())+'\\n')"
echo "Klart: insamlare.min.js och bokmarke-url.txt ($(wc -c < bokmarke-url.txt) tecken)"
