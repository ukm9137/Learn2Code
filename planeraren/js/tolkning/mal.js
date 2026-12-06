// Tolkar loggbokens flik "Mål" (/logbook/goals).
import { text, normaliseraAmne, arStegamne } from '../text.js';

const FLAGGA = /^(grön|gul|röd)\.\s*/i;

/** @returns {null | Array<{amne, amneIPortalen, typ, ht, vt, slutmal, flagga, strategi}>} */
export function tolkaMal(doc) {
  const tabell = [...doc.querySelectorAll('table')].find((t) =>
    [...t.querySelectorAll('thead th')].some((th) => text(th) === 'Slutmål'));
  if (!tabell) return null;

  const rubriker = [...tabell.querySelectorAll('thead th')].map(text);
  const kol = (namn) => rubriker.indexOf(namn);

  return [...tabell.querySelectorAll('tbody tr')].map((tr) => {
    const c = [...tr.children].map(text);
    const varde = (namn) => (kol(namn) >= 0 ? c[kol(namn)] || null : null);
    let strategi = varde('Strategier') || '';
    const f = FLAGGA.exec(strategi);
    strategi = strategi.replace(FLAGGA, '').trim();
    const amne = normaliseraAmne(varde('Ämne'));
    return {
      amne,
      amneIPortalen: varde('Ämne'),
      typ: arStegamne(amne) ? 'steg' : 'kurs',
      ht: varde('HT'),
      vt: varde('VT'),
      slutmal: varde('Slutmål'),
      flagga: f ? f[1].toLowerCase() : null,
      strategi: strategi || null
    };
  });
}
