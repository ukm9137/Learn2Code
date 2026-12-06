// Gör om insamlad data (JSON från insamlaren eller inklistrad HTML) till planerarens datamodell.
import { tolkaArbetsgang, tolkaVeckoplanering } from './arbetsgang.js';
import { tolkaMal } from './mal.js';
import { tolkaBedomningar } from './bedomningar.js';
import { tomModell, laggTillVecka, laggTillVeckoplanering, byggAmnen } from '../modell.js';

/** Webbläsarens egen HTML-tolk. I Node skickar testerna in jsdom i stället. */
const webblasarensTolk = (html) => new DOMParser().parseFromString(html, 'text/html');

/** Tolkar ett HTML-dokument och lägger det som hittas i modellen. Returnerar vad som hittades. */
export function tolkaDokument(doc, modell, { referens, procent } = {}) {
  const hittat = [];
  const ag = tolkaArbetsgang(doc, referens);
  if (ag) { laggTillVecka(modell, ag); hittat.push('arbetsgång'); }
  const vp = tolkaVeckoplanering(doc, referens, procent);
  if (vp) { laggTillVeckoplanering(modell, vp); hittat.push('veckoplanering'); }
  const mal = tolkaMal(doc);
  if (mal) { modell.mal = mal; hittat.push('mål'); }
  const bed = tolkaBedomningar(doc);
  if (bed) { modell.bedomningar = bed; hittat.push('bedömningar'); }
  return hittat;
}

/**
 * Tolkar det som klistrats in eller laddats upp.
 * Godtar: insamlarens JSON, ett objekt { "/logbook/…": "<html>" } eller ren HTML.
 * @param {string} indata
 * @param {{ parseHtml?: (html: string) => Document, nu?: Date }} [val]
 */
export function tolka(indata, { parseHtml = webblasarensTolk, nu = new Date() } = {}) {
  const modell = tomModell();
  const s = (indata || '').trim();
  if (!s) throw new Error('Det finns inget att läsa in.');

  let json = null;
  if (s.startsWith('{') || s.startsWith('[')) {
    try { json = JSON.parse(s); } catch { /* inte JSON – prova som HTML */ }
  }

  if (json && json.typ === 'kunskapsporten-insamling') {
    const referens = json.hamtad ? new Date(json.hamtad) : nu;
    modell.hamtad = json.hamtad || null;
    for (const sida of json.sidor || []) {
      const hittat = tolkaDokument(parseHtml(sida.html || ''), modell, { referens, procent: sida.procent });
      if (!hittat.length) modell.varningar.push(`Kände inte igen innehållet i "${sida.etikett || sida.sida}".`);
    }
    for (const f of json.fel || []) modell.varningar.push(`Insamlaren: ${f}`);
  } else if (json && typeof json === 'object' && !Array.isArray(json)) {
    for (const [nyckel, html] of Object.entries(json)) {
      if (typeof html !== 'string') continue;
      const hittat = tolkaDokument(parseHtml(html), modell, { referens: nu });
      if (!hittat.length) modell.varningar.push(`Kände inte igen innehållet i "${nyckel}".`);
    }
  } else if (s.includes('<')) {
    const hittat = tolkaDokument(parseHtml(s), modell, { referens: nu });
    if (!hittat.length) modell.varningar.push('Kände inte igen innehållet i HTML-koden.');
  } else {
    throw new Error('Kände inte igen texten. Klistra in det som insamlaren kopierade.');
  }

  modell.hamtad = modell.hamtad || nu.toISOString();
  byggAmnen(modell);
  return modell;
}
