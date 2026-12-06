// Hjälpfunktioner för text, ämnen och veckor. Fungerar både i webbläsaren och i Node (jsdom).

/** Text i ett element med alla blanksteg ihopslagna. */
export const text = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');

/** Text där <br> och block-element blir radbrytningar (jsdom saknar innerText). */
export function radtext(el) {
  if (!el) return '';
  const k = el.cloneNode(true);
  const doc = k.ownerDocument;
  k.querySelectorAll('br').forEach((br) => br.replaceWith(doc.createTextNode('\n')));
  k.querySelectorAll('p,div,li,h1,h2,h3,h4,h5,h6,tr').forEach((b) => b.append(doc.createTextNode('\n')));
  return k.textContent
    .split('\n')
    .map((r) => r.replace(/[ \t ]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Ämnen som läses i numrerade steg (resten är tematiska kurser). */
export const STEGAMNEN = ['Matematik', 'Engelska', 'Svenska', 'Svenska som andraspråk', 'Franska', 'Spanska', 'Tyska'];

/** Kända ämnesnamn, för att känna igen ämnet i en kursuppgift ("Kemi v. 49: …"). */
export const KANDA_AMNEN = [
  'Bild', 'Biologi', 'Engelska', 'Franska', 'Fysik', 'Geografi', 'Hem- och konsumentkunskap', 'Historia',
  'Idrott och hälsa', 'Kemi', 'Matematik', 'Musik', 'Religionskunskap', 'Samhällskunskap', 'Slöjd',
  'Spanska', 'Svenska', 'Teknik', 'Tyska', 'Programmering'
];

/**
 * Gör ämnesnamn jämförbara mellan sidorna:
 * "Svenska och SvA" → "Svenska", "Franska, språkval" → "Franska".
 */
export function normaliseraAmne(namn) {
  return (namn || '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/,\s*språkval$/i, '')
    .replace(/\s+och\s+SvA$/i, '');
}

export const arStegamne = (amne) => STEGAMNEN.includes(normaliseraAmne(amne));

/** Hitta ett känt ämne i början av en text, t.ex. "Kemi v. 49: Blandningar" → "Kemi". */
export function amneIText(t) {
  const s = (t || '').trim().toLowerCase();
  return KANDA_AMNEN.find((a) => s.startsWith(a.toLowerCase())) || null;
}

/* ---------- Veckor ---------- */

/** ISO-vecka för ett datum. */
export function isoVecka(datum) {
  const d = new Date(Date.UTC(datum.getFullYear(), datum.getMonth(), datum.getDate()));
  const dag = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dag);
  const ar = d.getUTCFullYear();
  const jan1 = new Date(Date.UTC(ar, 0, 1));
  return { ar, vecka: Math.ceil(((d - jan1) / 86400000 + 1) / 7) };
}

/** Måndagen i en ISO-vecka (lokal tid, kl 00). */
export function mandagIVecka(ar, vecka) {
  const jan4 = new Date(ar, 0, 4);
  const dag = jan4.getDay() || 7;
  return new Date(ar, 0, 4 - dag + 1 + (vecka - 1) * 7);
}

/**
 * "Vecka 49, 2026" → { ar: 2026, vecka: 49 }.
 * Saknas året ("Vecka 49") väljs det år som ligger närmast referensdatumet.
 */
export function tolkaVecka(t, referens = new Date()) {
  const m = /vecka\s*(\d{1,2})(?:\s*,\s*(\d{4}))?/i.exec(t || '');
  if (!m) return null;
  const vecka = Number(m[1]);
  if (m[2]) return { ar: Number(m[2]), vecka };
  const y = referens.getFullYear();
  const ar = [y - 1, y, y + 1].reduce((bast, kandidat) =>
    Math.abs(mandagIVecka(kandidat, vecka) - referens) < Math.abs(mandagIVecka(bast, vecka) - referens) ? kandidat : bast);
  return { ar, vecka };
}

export const veckoNyckel = ({ ar, vecka }) => `${ar}-v${String(vecka).padStart(2, '0')}`;

/** Svenska veckodagar i ordning, index 1 = måndag. */
export const VECKODAGAR = ['söndag', 'måndag', 'tisdag', 'onsdag', 'torsdag', 'fredag', 'lördag'];
