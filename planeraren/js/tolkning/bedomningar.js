// Tolkar loggbokens flik "Bedömningar" (/logbook/assessments).
import { text, radtext, normaliseraAmne, isoVecka } from '../text.js';

/** Hittar poäng i återkopplingen. Returnerar { fatt, max, delar } eller null. */
export function hittaPoang(t) {
  let m = /Din poäng:\s*(\d+)[\s\S]*?Max:\s*(\d+)/i.exec(t);
  if (m) return { fatt: +m[1], max: +m[2], delar: [] };
  m = /Din poäng\s*\/\s*Max\.?\s*poäng:\s*(\d+)\s*\/\s*(\d+)/i.exec(t);
  if (m) return { fatt: +m[1], max: +m[2], delar: [] };

  // "Höra: 5/12p", "14/14", "18 /18", "Resultat: 10/25 poäng"
  const delar = [];
  const re = /(?:([A-Za-zÅÄÖåäö][^:\n]{0,30}):\s*)?(\d+)\s*\/\s*(\d+)(?!\d)\s*(?:p\b|poäng)?/g;
  for (const d of t.matchAll(re)) {
    const fatt = +d[2];
    const max = +d[3];
    if (max > 0 && fatt <= max) delar.push({ namn: (d[1] || '').trim() || null, fatt, max });
  }
  if (!delar.length) return null;
  return {
    fatt: delar.reduce((s, d) => s + d.fatt, 0),
    max: delar.reduce((s, d) => s + d.max, 0),
    delar: delar.length > 1 ? delar : []
  };
}

const MAL = '(?:ditt|dina|ert)\\s+(?:termins|slut)?mål';
const NEKAN = /\b(?:inte|ej|icke)\b/i;

/** Relationen till målet i en enda mening. */
function relationIMening(m) {
  if (new RegExp('under\\s+(?:i\\s+)?' + MAL, 'i').test(m)) return 'under';
  if (new RegExp('för att nå\\s+' + MAL + '\\s+behöver', 'i').test(m)) return 'under';
  // "i fas med ditt terminsmål" – men "inte … i fas med ditt terminsmål" betyder under.
  const iLinje = new RegExp('i\\s+(?:fas|linje|nivå)\\s+med\\s+' + MAL, 'i').exec(m);
  if (iLinje) return NEKAN.test(m.slice(0, iLinje.index)) ? 'under' : 'i-linje';
  const over = new RegExp('över\\s+(?:ditt\\s+)?(?:termins|slut)?mål', 'i').exec(m);
  if (over) return NEKAN.test(m.slice(0, over.index)) ? null : 'over';
  return null;
}

/**
 * Hur resultatet förhåller sig till elevens mål enligt lärarens text.
 * Varje mening läses för sig, så att ett "inte" längre fram i meningen räknas.
 * Säger någon mening "under" vinner det, eftersom det är det eleven behöver se.
 */
export function relationTillMal(t) {
  let svar = null;
  for (const mening of String(t || '').split(/(?<=[.!?])\s+|\n+/)) {
    const r = relationIMening(mening);
    if (r === 'under') return 'under';
    if (r && !svar) svar = r;
  }
  return svar;
}

/** Bokstavsnivåer i texten, t.ex. "Kartkunskap: A". */
function nivaer(rader) {
  return rader
    .map((r) => /^([^:]{2,40}):\s*([A-F])$/.exec(r))
    .filter(Boolean)
    .map((m) => ({ namn: m[1].trim(), niva: m[2] }));
}

/** Grov signal för trenden: +1 bra, 0 neutralt, -1 behöver uppmärksamhet. */
function signal(b) {
  if (b.missadDeadline) return -1;
  if (b.relationTillMal === 'under') return -1;
  if (b.relationTillMal === 'over') return 1;
  if (b.poang && b.poang.max > 0) {
    const andel = b.poang.fatt / b.poang.max;
    if (andel >= 0.8) return 1;
    if (b.poang.godkantGrans != null) return b.poang.fatt < b.poang.godkantGrans ? -1 : 0;
    if (andel < 0.5) return -1;
  }
  if (b.relationTillMal === 'i-linje') return 1;
  return 0;
}

/** @returns {null | Array} bedömningar, nyaste först */
export function tolkaBedomningar(doc) {
  const lista = doc.querySelector('.latest-assessments');
  if (!lista) return null;

  return [...lista.querySelectorAll(':scope > li')].map((li) => {
    const datum = text(li.querySelector('.assessment-date')) || null;
    const amneIPortalen = text(li.querySelector('h5'));
    const brod = radtext(li.querySelector('p'));
    const rader = brod.split('\n').filter(Boolean);
    const poang = hittaPoang(brod);
    if (poang) {
      const g = /För godkänt krävs (\d+)/i.exec(brod);
      poang.godkantGrans = g ? +g[1] : null;
    }
    const steg = /\bsteg\s*(\d+)/i.exec(brod);
    const b = {
      datum,
      ...(datum ? isoVecka(new Date(`${datum}T12:00:00`)) : { ar: null, vecka: null }),
      amne: normaliseraAmne(amneIPortalen),
      amneIPortalen,
      rubrik: rader[0] || '',
      text: brod,
      poang,
      steg: steg ? +steg[1] : null,
      nivaer: nivaer(rader),
      relationTillMal: relationTillMal(brod),
      missadDeadline: /inte redovisat|deadline var/i.test(brod)
    };
    b.signal = signal(b);
    return b;
  });
}
