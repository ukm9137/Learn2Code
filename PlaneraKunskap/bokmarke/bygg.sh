#!/usr/bin/env bash
# Komprimerar insamlare.js till insamlare.min.js, som bokmärket byggs av.
# Kör efter varje ändring i insamlare.js:  bash bygg.sh
set -euo pipefail
cd "$(dirname "$0")"
npx --yes esbuild@0.25 insamlare.js --minify --legal-comments=none --outfile=insamlare.min.js
echo "Klart: insamlare.min.js ($(wc -c < insamlare.min.js) tecken)"
