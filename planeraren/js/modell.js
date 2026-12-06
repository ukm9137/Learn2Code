// Planerarens gemensamma datamodell.
//
// {
//   version: 1,
//   hamtad: "2026-12-06T10:00:00.000Z",
//   amnen: [{ amne, typ: "steg" | "kurs", mal?: {...} }],
//   veckor: [{                       // från Arbetsgång, en per vecka
//     ar, vecka,
//     kurser: [{ kurs, detaljer, uppgifter: [{ id, titel, amne, typ, dagar: ["måndag", …] }] }],
//     kommunikationspass: [{ amne, amneIPortalen, innehall, nar, lankar: [{ text, url, iPortalen }] }]
//   }],
//   veckoplanering: [{ ar, vecka, procent, amnen: [{ amne, klara, totalt }] }],
//   mal: [{ amne, typ, ht, vt, slutmal, flagga: "gul" | null, strategi }],
//   bedomningar: [{ datum, ar, vecka, amne, rubrik, text, poang: { fatt, max, delar, godkantGrans } | null,
//                   steg, nivaer, relationTillMal: "over" | "i-linje" | "under" | null,
//                   missadDeadline, signal: -1 | 0 | 1 }],
//   varningar: ["…"]
// }
//
// Stegämnen (matematik, språk) och tematiska kurser (t.ex. "Uppbyggnad") skiljs åt med `typ`.

import { arStegamne, veckoNyckel } from './text.js';

export const MODELLVERSION = 1;

export function tomModell() {
  return { version: MODELLVERSION, hamtad: null, amnen: [], veckor: [], veckoplanering: [], mal: [], bedomningar: [], varningar: [] };
}

const sortera = (lista) => lista.sort((a, b) => (a.ar - b.ar) || (a.vecka - b.vecka));

/** Lägger till en veckas arbetsgång. Samma vecka igen ersätter den gamla. */
export function laggTillVecka(modell, vecka) {
  if (vecka.ar == null) { modell.veckor.push(vecka); return; }
  modell.veckor = modell.veckor.filter((v) => v.ar == null || veckoNyckel(v) !== veckoNyckel(vecka));
  modell.veckor.push(vecka);
  sortera(modell.veckor);
}

/** Lägger till veckoplanering. Har den nya ingen procentsats behålls en tidigare som har det. */
export function laggTillVeckoplanering(modell, vp) {
  const fanns = modell.veckoplanering.find((v) => v.ar != null && v.ar === vp.ar && v.vecka === vp.vecka);
  if (fanns) {
    if (vp.procent == null && fanns.procent != null) return;
    modell.veckoplanering.splice(modell.veckoplanering.indexOf(fanns), 1);
  }
  modell.veckoplanering.push(vp);
  sortera(modell.veckoplanering);
}

/** Sammanställer alla ämnen som förekommer, med typ och mål. */
export function byggAmnen(modell) {
  const namn = new Set();
  modell.mal.forEach((m) => namn.add(m.amne));
  modell.bedomningar.forEach((b) => namn.add(b.amne));
  modell.veckor.forEach((v) => {
    v.kommunikationspass.forEach((p) => namn.add(p.amne));
    v.kurser.forEach((k) => namn.add(k.kurs));
  });
  modell.veckoplanering.forEach((v) => v.amnen.forEach((a) => namn.add(a.amne)));
  namn.delete('');
  modell.amnen = [...namn].sort((a, b) => a.localeCompare(b, 'sv')).map((amne) => {
    const mal = modell.mal.find((m) => m.amne === amne) || null;
    return { amne, typ: arStegamne(amne) ? 'steg' : 'kurs', mal };
  });
  return modell;
}
