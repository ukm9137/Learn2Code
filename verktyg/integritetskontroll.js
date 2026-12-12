#!/usr/bin/env node
// Integritetskontroll: stoppar riktiga namn och portal-id:n från att hamna i repot.
//
// Två sorters regler:
//  1. Allmänna mönster (står här, eftersom de inte avslöjar något):
//     Google-dokument-id, riktiga uppgifts-id från portalen, GUID:er, e-postadresser
//     och alla filer under data/.
//  2. Egna förbjudna ord, t.ex. elevens namn. De står i data/forbjudna-ord.txt
//     (gitignorerad, en per rad) så att själva namnen aldrig committas.
//
// Användning:
//   node verktyg/integritetskontroll.js           kontrollerar alla filer i git
//   node verktyg/integritetskontroll.js --staged  kontrollerar det som ska committas (pre-commit)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ORDFIL = path.join(ROT, 'data', 'forbjudna-ord.txt');

/** Mönster som aldrig får finnas i committade filer. */
export const MONSTER = [
  { namn: 'Google-dokument-id', re: /2PACX-[A-Za-z0-9_-]{20,}/ },
  { namn: 'uppgifts-id från portalen', re: /\/task\/\d{4,}/ },
  { namn: 'GUID (t.ex. uppgifts-id från arbetsgången)', re: /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i },
  { namn: 'e-postadress', re: /\b[A-Za-z0-9._%+-]+@(?!anthropic\.com\b|example\.(?:com|org)\b)[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/ }
];

/** Filer som inte granskas (genererade, eller beskriver själva reglerna). */
// PlaneraKunskap/vendor/anthropic.mjs är Anthropics SDK paketerad till en fil (genererad av
// PlaneraKunskap/bygg-sdk.sh). Den innehåller en mall i GUID-form som SDK:n slumpar fram
// id:n ur. Mallen ser ut som en GUID men är ingen uppgift.
const UNDANTAG = new Set(['package-lock.json', 'PlaneraKunskap/vendor/anthropic.mjs']);

/** Läser egna förbjudna ord. Tomma rader och rader som börjar med # hoppas över. */
export function lasForbjudnaOrd(fil = ORDFIL) {
  try {
    return fs.readFileSync(fil, 'utf8')
      .split('\n')
      .map((r) => r.trim())
      .filter((r) => r && !r.startsWith('#'));
  } catch {
    return [];
  }
}

/**
 * Granskar en fils innehåll. Returnerar en lista med fynd.
 * Fynden visar inte det hemliga ordet, bara vilken regel och vilken rad.
 */
export function granska(filnamn, innehall, ord = []) {
  const fynd = [];
  if (/^data\//.test(filnamn)) {
    fynd.push({ filnamn, rad: 0, regel: 'filer i data/ får aldrig committas' });
    return fynd;
  }
  if (UNDANTAG.has(filnamn)) return fynd;
  const sma = ord.map((o) => o.toLowerCase());
  innehall.split('\n').forEach((text, i) => {
    for (const m of MONSTER) if (m.re.test(text)) fynd.push({ filnamn, rad: i + 1, regel: m.namn });
    const t = text.toLowerCase();
    sma.forEach((o, j) => {
      if (t.includes(o)) fynd.push({ filnamn, rad: i + 1, regel: `förbjudet ord nr ${j + 1} i data/forbjudna-ord.txt` });
    });
  });
  return fynd;
}

/**
 * Avsändaradressen i en commit blir offentlig på GitHub. Bara anonyma adresser tillåts,
 * t.ex. GitHubs <id>+<namn>@users.noreply.github.com.
 */
export function tillatenAvsandare(epost) {
  return /@users\.noreply\.github\.com$/i.test(epost) || /^noreply@(anthropic|github)\.com$/i.test(epost);
}

const git = (...arg) => execFileSync('git', arg, { cwd: ROT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

/** Granskar alla spårade filer, eller bara det som är köat för commit. */
export function granskaRepo({ staged = false, ord = lasForbjudnaOrd() } = {}) {
  const filer = staged
    ? git('diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z').split('\0').filter(Boolean)
    : git('ls-files', '-z').split('\0').filter(Boolean);
  const fynd = [];
  for (const f of filer) {
    let innehall = '';
    if (!/^data\//.test(f)) {
      try {
        innehall = staged ? git('show', `:${f}`) : fs.readFileSync(path.join(ROT, f), 'utf8');
      } catch { continue; } // t.ex. borttagen fil
      if (innehall.includes('\0')) continue; // binärfil
    }
    fynd.push(...granska(f, innehall, ord));
  }
  return { filer: filer.length, ord: ord.length, fynd };
}

// Körs direkt från kommandoraden.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const staged = process.argv.includes('--staged');
  const { filer, ord, fynd } = granskaRepo({ staged });
  if (staged) {
    const m = /<([^>]*)>/.exec(git('var', 'GIT_AUTHOR_IDENT'));
    const epost = m ? m[1] : '';
    if (!tillatenAvsandare(epost)) {
      fynd.push({
        filnamn: '(commitens avsändare)',
        rad: 0,
        regel: 'e-postadressen syns offentligt på GitHub. Använd GitHubs anonyma adress: ' +
          'git config user.email "<id>+<användarnamn>@users.noreply.github.com" (finns under github.com/settings/emails)'
      });
    }
  }
  if (!ord) {
    console.warn('Obs: data/forbjudna-ord.txt saknas eller är tom – bara de allmänna mönstren kontrolleras.');
  }
  if (fynd.length) {
    console.error(`\nSTOPP: möjliga personuppgifter hittades (${fynd.length}):`);
    for (const f of fynd) console.error(`  ${f.filnamn}${f.rad ? `:${f.rad}` : ''}  –  ${f.regel}`);
    console.error('\nTa bort uppgifterna (eller flytta filen till data/) och försök igen.');
    process.exit(1);
  }
  console.log(`Integritetskontroll OK: ${filer} filer granskade, ${ord} egna förbjudna ord.`);
}
