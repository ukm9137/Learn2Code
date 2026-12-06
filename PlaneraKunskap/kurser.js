// ===== kurser.js =====
// Innehållet i ämnena finns i stegen och temana i Kunskapsporten (/course/Step/… och
// /course/Theme/…), inte i loggboken. Bokmärket skickar med länkarna till dem från
// portalens meny. Här läses sidorna via portalfliken, och ur listan "Lärandemål och
// uppgifter" plockas uppgifterna för denna och nästa vecka ut och läses också.

import { data, spara } from "./data.js";
import { htmlTillText, lankarIHtml } from "./portal.js";
import { begarManga } from "./material.js";

const MAX_KURSER = 15;
const MAX_UPPGIFTER = 15;
const KURS_TECKEN = 6000;
const UPPGIFT_TECKEN = 15000;

// Veckonummer enligt ISO 8601 (som i svenska almanackor)
export function isoVecka(datum) {
    const d = new Date(Date.UTC(datum.getFullYear(), datum.getMonth(), datum.getDate()));
    const dag = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dag);
    const arsStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil(((d - arsStart) / 86400000 + 1) / 7);
}

// Denna och nästa vecka. På lördag och söndag räknas nästa vecka som "denna".
export function aktuellaVeckor(nu = new Date()) {
    const d = new Date(nu);
    if (d.getDay() === 6) d.setDate(d.getDate() + 2);
    if (d.getDay() === 0) d.setDate(d.getDate() + 1);
    const nasta = new Date(d);
    nasta.setDate(nasta.getDate() + 7);
    return [isoVecka(d), isoVecka(nasta)];
}

// Vilka veckor en rubrik gäller: "v. 50", "v.2 och 3", "v. 50-51", "Uppgift vecka 12" …
export function veckorIRubrik(rubrik) {
    const veckor = [];
    const monster = /\bv(?:ecka|\.)?\s*(\d{1,2})(?:\s*(?:-|–|och|,)\s*(?:v\.?\s*)?(\d{1,2})\b)?/gi;
    let m;
    while ((m = monster.exec(rubrik)) !== null) {
        const fran = Number(m[1]);
        const till = m[2] ? Number(m[2]) : fran;
        if (fran < 1 || fran > 53 || till < 1 || till > 53) continue;
        if (till >= fran) {
            for (let v = fran; v <= till && v - fran < 10; v++) veckor.push(v);
        } else {
            // Över årsskiftet, t.ex. "v. 51-2"
            for (let v = fran; v <= 53; v++) veckor.push(v);
            for (let v = 1; v <= till; v++) veckor.push(v);
        }
    }
    return veckor;
}

export function arAktuell(rubrik, veckor) {
    return veckorIRubrik(rubrik).some(function (v) { return veckor.includes(v); });
}

export function harKurser() {
    return !!(data.portal && data.portal.kurser && data.portal.kurser.length > 0);
}

// Läser stegen och temana och veckans uppgifter i dem.
// visa(text) får lägesrapporter. Ger tillbaka { kurser, uppgifter, veckor }.
export async function hamtaKursmaterial(visa) {
    const kurser = data.portal.kurser.slice(0, MAX_KURSER);
    const veckor = aktuellaVeckor();

    const kurssidor = await begarManga(kurser.map(function (k) { return k.url; }), function (klara, totalt) {
        visa("Läser steg och teman i portalen … " + klara + " av " + totalt);
    });

    const resultat = [];
    const uppgiftsLankar = [];
    kurssidor.forEach(function (s) {
        const kurs = kurser.find(function (k) { return k.url === s.url; });
        const text = htmlTillText(s.html);
        const aktuella = lankarIHtml(s.html).filter(function (l) {
            return /\/task\/\d+/i.test(l.url) && arAktuell(l.titel, veckor);
        });
        resultat.push({
            url: s.url,
            titel: (kurs && kurs.titel) || text.split("\n")[0] || s.url,
            text: text.slice(0, KURS_TECKEN),
            uppgifter: aktuella.map(function (l) { return { url: l.url, titel: l.titel, text: "" }; })
        });
        aktuella.forEach(function (l) {
            if (!uppgiftsLankar.includes(l.url)) uppgiftsLankar.push(l.url);
        });
    });

    const lankar = uppgiftsLankar.slice(0, MAX_UPPGIFTER);
    const uppgiftssidor = await begarManga(lankar, function (klara, totalt) {
        visa("Läser uppgifterna för v. " + veckor.join(" och ") + " … " + klara + " av " + totalt);
    });
    uppgiftssidor.forEach(function (s) {
        const text = htmlTillText(s.html).slice(0, UPPGIFT_TECKEN);
        resultat.forEach(function (k) {
            k.uppgifter.forEach(function (u) { if (u.url === s.url) u.text = text; });
        });
    });

    data.portal.kursmaterial = { hamtad: new Date().toISOString(), veckor: veckor, kurser: resultat };
    fyllKortMedKursmaterial();
    spara();
    return { kurser: resultat.length, uppgifter: uppgiftssidor.length, veckor: veckor };
}

// Alla lästa uppgifter i kurserna, med kursens namn
export function kursuppgifter() {
    const km = data.portal && data.portal.kursmaterial;
    if (!km) return [];
    const ut = [];
    km.kurser.forEach(function (k) {
        k.uppgifter.forEach(function (u) {
            if (u.text) ut.push({ kurs: k.titel, url: u.url, titel: u.titel, text: u.text });
        });
    });
    return ut;
}

// Kort som länkar till en läst kursuppgift får uppgiftens text, så att quiz och plugghjälp kan använda den
export function fyllKortMedKursmaterial() {
    const lasta = kursuppgifter();
    data.uppgifter.forEach(function (u) {
        u.lankar.forEach(function (l) {
            if (l.text) return;
            const k = lasta.find(function (x) { return x.url.toLowerCase() === l.url.toLowerCase(); });
            if (k) {
                l.text = k.text;
                u.quiz = [];
            }
        });
    });
}
