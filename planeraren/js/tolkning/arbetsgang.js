// Tolkar loggbokens flik "Arbetsgång" (/logbook/workpath) och sidopanelen "Veckoplanering".
import { text, normaliseraAmne, amneIText, tolkaVecka, VECKODAGAR } from '../text.js';

const rubrikerFor = (tabell) => [...tabell.querySelectorAll('thead th')].map(text);

/** Gör tabellrader till objekt där nycklarna är kolumnrubrikerna. */
function rader(tabell) {
  const rubriker = rubrikerFor(tabell);
  return [...tabell.querySelectorAll('tbody tr')].map((tr) => {
    const celler = [...tr.children];
    const rad = {};
    rubriker.forEach((r, i) => { rad[r] = celler[i] || null; });
    return rad;
  });
}

function lankar(cell) {
  if (!cell) return [];
  return [...cell.querySelectorAll('a[href]')]
    .map((a) => {
      const url = a.getAttribute('href');
      let iPortalen = false;
      try { iPortalen = new URL(url, 'https://portal.kunskapsskolan.se/').hostname === 'portal.kunskapsskolan.se'; } catch { /* ogiltig adress */ }
      return { text: text(a), url, iPortalen };
    })
    .filter((l) => /^https?:\/\//i.test(l.url) || l.url.startsWith('/'));
}

/** Uppgifter i kurstabellen, med eventuella dagar eleven kryssat i. */
function kursuppgifter(cell) {
  if (!cell) return [];
  return [...cell.querySelectorAll('.week-planning-course-task')].map((el) => {
    const box = el.querySelector('.task-box');
    const titel = text(box);
    const kryss = [...el.querySelectorAll('input[type="checkbox"]')];
    const id = (kryss[0]?.getAttribute('id') || '').replace(/^[^-]+-/, '') || null;
    const dagar = kryss
      .filter((k) => k.hasAttribute('checked'))
      .map((k) => VECKODAGAR[Number(k.getAttribute('value'))])
      .filter(Boolean);
    const typ = box ? [...box.classList].filter((c) => c !== 'task-box').join(' ') || null : null;
    return { id, titel, amne: amneIText(titel), typ, dagar };
  });
}

/**
 * Tolkar arbetsgången för en vecka.
 * @returns {null | {ar, vecka, kurser: Array, kommunikationspass: Array}}
 */
export function tolkaArbetsgang(doc, referens) {
  const tabeller = [...doc.querySelectorAll('table')];
  const kurstabell = tabeller.find((t) => rubrikerFor(t)[0] === 'Kurs');
  const passtabell = tabeller.find((t) => {
    const r = rubrikerFor(t);
    return r[0] === 'Ämne' && r.includes('Innehåll');
  });
  if (!kurstabell && !passtabell) return null;

  const vecka = tolkaVecka(text(doc.querySelector('.calendar-selector span')), referens);

  const kurser = kurstabell
    ? rader(kurstabell).map((r) => {
      const detaljer = {};
      for (const [k, cell] of Object.entries(r)) {
        if (!['Kurs', 'Uppgift'].includes(k) && text(cell)) detaljer[k] = text(cell);
      }
      return { kurs: text(r.Kurs), detaljer, uppgifter: kursuppgifter(r.Uppgift) };
    })
    : [];

  const kommunikationspass = passtabell
    ? rader(passtabell).map((r) => ({
      amne: normaliseraAmne(text(r['Ämne'])),
      amneIPortalen: text(r['Ämne']),
      innehall: text(r['Innehåll']),
      nar: text(r['När']),
      lankar: lankar(r.Uppgift)
    }))
    : [];

  return { ...(vecka || { ar: null, vecka: null }), kurser, kommunikationspass };
}

/**
 * Tolkar sidopanelen "Veckoplanering": hur många av veckans mål som är klara per ämne.
 * @param {string} [procentText] t.ex. "91%" (läses av insamlaren separat)
 */
export function tolkaVeckoplanering(doc, referens, procentText = '') {
  const panel = doc.querySelector('.week-planner-div');
  if (!panel) return null;
  const vecka = tolkaVecka(text(panel.querySelector('.weekselector-small span')), referens);
  const amnen = [...panel.querySelectorAll('.tab-panel .open-close')].map((oc) => {
    const cirklar = [...oc.querySelectorAll('.goals-progress .progress-circle')];
    return {
      amne: normaliseraAmne(text(oc.querySelector('h5'))),
      amneIPortalen: text(oc.querySelector('h5')),
      klara: cirklar.filter((c) => c.classList.contains('complete')).length,
      totalt: cirklar.length
    };
  });
  const p = /(\d{1,3})\s*%/.exec(procentText || text(panel.querySelector('.progress-bar')));
  return { ...(vecka || { ar: null, vecka: null }), procent: p ? Number(p[1]) : null, amnen };
}
