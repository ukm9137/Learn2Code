#!/usr/bin/env bash
# Bygger om vendor/anthropic.mjs (Anthropics SDK som en enda fil för webbläsaren).
# Behövs bara när man vill uppdatera SDK:n. Kör: bash bygg-sdk.sh
set -euo pipefail

HAR="$(cd "$(dirname "$0")" && pwd)"
TMP="$(mktemp -d)"
cd "$TMP"
npm init -y >/dev/null
npm install --silent @anthropic-ai/sdk esbuild
echo 'export { default, Anthropic, APIError, AuthenticationError, RateLimitError, APIConnectionError, BadRequestError, PermissionDeniedError, PaymentRequiredError } from "@anthropic-ai/sdk";' > entry.mjs
npx esbuild entry.mjs --bundle --format=esm --platform=browser --minify --legal-comments=eof --outfile="$HAR/vendor/anthropic.mjs"
cp node_modules/@anthropic-ai/sdk/LICENSE "$HAR/vendor/ANTHROPIC-SDK-LICENSE"
rm -rf "$TMP"
echo "Klart: vendor/anthropic.mjs"
