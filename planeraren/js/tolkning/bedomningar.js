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

/** Hur resultatet förhåller sig till elevens mål enligt lärarens text. */
export function relationTillMal(t) {
  if (/inte i fas med ditt (termins)?mål|under (i )?ditt (termins)?mål|för att nå ditt (termins)?mål behöver/i.test(t)) return 'under';
  if (/över (ditt )?(termins)?mål/i.test(t)) return 'over';
  if (/i linje med ditt (termins)?mål|i fas med ditt (termins)?mål|i nivå med ditt (termins)?mål/i.test(t)) return 'i-linje';
  return null;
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
