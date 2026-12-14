// Planeringssidan: läser in data från insamlaren och visar den.
// All text från portalen sätts med textContent, aldrig som HTML.
import { tolka } from './tolkning/index.js';
import { sparaModell, hamtaModell, raderaModell } from './lagring.js';
import { isoVecka, veckoNyckel } from './text.js';

const $ = (id) => document.getElementById(id);

/** Skapar ett element: el('p', { class: 'x' }, 'text', barn …) */
function el(tagg, attr = {}, ...barn) {
  const e = document.createElement(tagg);
  for (const [k, v] of Object.entries(attr)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const b of barn.flat()) if (b != null && b !== false) e.append(b instanceof Node ? b : String(b));
  return e;
}

const saker = (url) => /^https?:\/\//i.test(url) ? url : url.startsWith('/') ? `https://portal.kunskapsskolan.se${url}` : null;
const lank = (l) => {
  const url = saker(l.url);
  return url ? el('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, l.text || 'Länk') : l.text;
};

const SIGNAL = { 1: ['bra', 'Går bra'], 0: ['neutral', 'Läs själv'], [-1]: ['obs', 'Behöver jobbas med'] };
const RELATION = { over: 'Över målet', 'i-linje': 'I linje med målet', under: 'Under målet' };

let modell = null;
let valdVecka = null;

/* ---------- Inläsning ---------- */

function meddela(text, fel = false) {
  const m = $('meddelande');
  m.textContent = text;
  m.className = fel ? 'fel' : 'ok';
}

function lasIn(text) {
  try {
    modell = tolka(text);
    if (!sparaModell(modell)) meddela('Inläst, men kunde inte sparas i webbläsaren.', true);
    else meddela('Inläst!');
    $('indata').value = '';
    valdVecka = null;
    visa();
    return true;
  } catch (e) {
    meddela(e.message, true);
    return false;
  }
}

$('lasIn').addEventListener('click', () => lasIn($('indata').value));
$('indata').addEventListener('paste', () => setTimeout(() => lasIn($('indata').value), 0));
$('fil').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  if (f) lasIn(await f.text());
});
document.addEventListener('dragover', (e) => e.preventDefault());
document.addEventListener('drop', async (e) => {
  e.preventDefault();
  const f = e.dataTransfer.files[0];
  if (f) lasIn(await f.text());
});
$('rensa').addEventListener('click', () => {
  raderaModell();
  modell = null;
  $('resultat').hidden = true;
  meddela('Sparad data borttagen.');
});

/* ---------- Visning ---------- */

function visa() {
  if (!modell) return;
  $('resultat').hidden = false;
  const hamtad = modell.hamtad ? new Date(modell.hamtad) : null;
  $('hamtad').textContent = hamtad
    ? `Hämtat ${hamtad.toLocaleString('sv-SE', { dateStyle: 'long', timeStyle: 'short' })}.`
    : '';
  $('varningar').replaceChildren(...modell.varningar.map((v) => el('li', {}, v)));
  visaVeckor();
  visaVeckoplanering();
  visaMal();
  visaBedomningar();
}

function visaVeckor() {
  const veckor = modell.veckor.filter((v) => v.vecka != null);
  if (!veckor.length) {
    $('veckoflikar').replaceChildren();
    $('vecka').replaceChildren(el('p', { class: 'tom' }, 'Ingen arbetsgång inläst.'));
    return;
  }
  const nu = veckoNyckel(isoVecka(new Date()));
  if (!valdVecka || !veckor.some((v) => veckoNyckel(v) === valdVecka)) {
    valdVecka = (veckor.find((v) => veckoNyckel(v) === nu) || veckor[veckor.length - 1]);
    valdVecka = veckoNyckel(valdVecka);
  }
  $('veckoflikar').replaceChildren(...veckor.map((v) => {
    const nyckel = veckoNyckel(v);
    const b = el('button', { type: 'button', role: 'tab', 'aria-selected': String(nyckel === valdVecka), class: nyckel === valdVecka ? 'vald' : '' },
      `Vecka ${v.vecka}`, nyckel === nu ? ' (nu)' : '');
    b.addEventListener('click', () => { valdVecka = nyckel; visaVeckor(); });
    return b;
  }));

  const v = veckor.find((x) => veckoNyckel(x) === valdVecka);
  const kurser = v.kurser.map((k) => el('li', {},
    el('strong', {}, k.kurs),
    Object.keys(k.detaljer).length ? el('span', { class: 'liten' }, ' – ', Object.entries(k.detaljer).map(([a, b]) => `${a}: ${b}`).join(', ')) : null,
    k.uppgifter.length
      ? el('ul', {}, k.uppgifter.map((u) => el('li', {}, u.titel,
        u.dagar.length ? el('span', { class: 'etikett' }, u.dagar.join(', ')) : null)))
      : el('div', { class: 'tom liten' }, 'Inga uppgifter')));

  const pass = v.kommunikationspass.map((p) => el('li', {},
    el('strong', {}, p.amne), ': ', p.innehall || '–',
    p.nar ? el('span', { class: 'etikett' }, p.nar) : null,
    p.lankar.length ? el('div', { class: 'lankar' }, p.lankar.map(lank)) : null));

  $('vecka').replaceChildren(
    el('h3', {}, 'Kurser'), kurser.length ? el('ul', { class: 'lista' }, kurser) : el('p', { class: 'tom' }, 'Inga kurser denna vecka.'),
    el('h3', {}, 'Kommunikationspass'), pass.length ? el('ul', { class: 'lista' }, pass) : el('p', { class: 'tom' }, 'Inga pass denna vecka.'));
}

function visaVeckoplanering() {
  if (!modell.veckoplanering.length) {
    $('veckoplanering').replaceChildren(el('p', { class: 'tom' }, 'Ingen veckoplanering inläst.'));
    return;
  }
  $('veckoplanering').replaceChildren(...modell.veckoplanering.slice().reverse().map((vp) => el('div', { class: 'vp' },
    el('h3', {}, `Vecka ${vp.vecka}`, vp.procent != null ? el('span', { class: 'procent' }, `${vp.procent} %`) : null),
    el('ul', { class: 'framsteg' }, vp.amnen.map((a) => el('li', {},
      el('span', { class: 'amne' }, a.amne),
      el('progress', { max: a.totalt || 1, value: a.klara }),
      el('span', { class: 'liten' }, `${a.klara} av ${a.totalt}`)))))));
}

// Målen är alltid hopfällda: när sidan ritas, och när fliken lämnas.
const malRuta = $('malRuta');
document.addEventListener('visibilitychange', () => { if (document.hidden) malRuta.open = false; });
window.addEventListener('pagehide', () => { malRuta.open = false; });

function visaMal() {
  malRuta.open = false;
  if (!modell.mal.length) {
    $('mal').replaceChildren(el('p', { class: 'tom' }, 'Inga mål inlästa.'));
    return;
  }
  $('mal').replaceChildren(el('table', {},
    el('thead', {}, el('tr', {}, ['Ämne', 'HT', 'VT', 'Slutmål', 'Strategi'].map((r) => el('th', {}, r)))),
    el('tbody', {}, modell.mal.map((m) => el('tr', { class: m.flagga ? `flagga-${m.flagga}` : '' },
      el('td', {}, m.amne, m.typ === 'steg' ? el('span', { class: 'etikett' }, 'steg') : null),
      el('td', {}, m.ht || ''), el('td', {}, m.vt || ''), el('td', {}, m.slutmal || ''),
      el('td', {}, m.flagga ? el('span', { class: `flagga ${m.flagga}` }, m.flagga) : null, m.strategi || ''))))));
}

function visaBedomningar() {
  if (!modell.bedomningar.length) {
    $('bedomningar').replaceChildren(el('p', { class: 'tom' }, 'Ingen återkoppling inläst.'));
    return;
  }
  $('bedomningar').replaceChildren(el('ul', { class: 'bedomningar' }, modell.bedomningar.map((b) => {
    const [klass, ord] = SIGNAL[b.signal] || SIGNAL[0];
    // Målnivån: lärarens egna ord om målet går före den grova signalen.
    const malniva = b.relationTillMal ? RELATION[b.relationTillMal] : ord;
    const steg = b.nastaSteg || [];
    return el('li', { class: `signal-${klass}` },
      el('div', { class: 'rad' },
        el('span', { class: 'datum' }, b.datum || ''),
        el('strong', {}, b.amne),
        b.insats === 'bra' ? el('span', { class: 'etikett insats', title: 'Läraren berömmer din insats' }, '👍 Bra insats') : null,
        el('span', { class: `markor ${klass}`, title: 'Nivå jämfört med ditt mål' }, malniva),
        b.poang ? el('span', { class: 'etikett' }, `${b.poang.fatt}/${b.poang.max} p`) : null,
        b.missadDeadline ? el('span', { class: 'etikett obs' }, 'Missad deadline') : null),
      steg.length
        ? el('div', { class: 'nasta-steg' }, el('strong', {}, 'Nästa steg:'), el('ul', {}, steg.map((t) => el('li', {}, t))))
        : null,
      el('details', {}, el('summary', {}, b.rubrik || 'Visa text'), el('p', { class: 'brodtext' }, b.text)));
  })));
}

/* ---------- Start ---------- */
modell = hamtaModell();
visa();

/* ---------- Ta emot från bokmärket ----------
   Bokmärket öppnar planeraren och skickar loggboken med postMessage.
   Bara meddelanden från Kunskapsporten tas emot. */
const PORTALEN = 'https://portal.kunskapsskolan.se';
if (window.opener) {
  window.addEventListener('message', (e) => {
    if (e.origin !== PORTALEN || typeof e.data !== 'string') return;
    if (lasIn(e.data) && e.source) e.source.postMessage('ks-planerare-mottaget', e.origin);
  });
  try { window.opener.postMessage('ks-planerare-redo', PORTALEN); } catch { /* inget */ }
}
