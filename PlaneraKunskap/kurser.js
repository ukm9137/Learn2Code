// ===== kurser.js =====
// Innehållet i ämnena finns i stegen och temana i Kunskapsporten (/course/Step/… och
// /course/Theme/…), inte i loggboken. Bokmärket skickar med länkarna till dem från
// portalens meny. Här läses sidorna via portalfliken, och ur listan "Lärandemål och
// uppgifter" plockas uppgifterna för denna och nästa vecka ut och läses också.

import { data, spara } from "./data.js";
import { htmlTillText, lankarIHtml } from "./portal.js";
import { begarManga } from "./material.js";

const MAX_KURSER = 25;      // sidor från menyn
const MAX_SIDOR = 70;       // sidor från menyn och deras flikar tillsammans
// Flikar som bara har ordlistor och grammatik, inga uppgifter
const ONODIGA_FLIKAR = /^(begreppslista|ordbank|minigrammatik|ordlista)$/i;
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

// Adressen utan skillnad på stora och små bokstäver (portalen skriver både Step och step)
function nyckel(url) {
    try {
        return new URL(url).pathname.replace(/\/$/, "").toLowerCase();
    } catch {
        return url.toLowerCase();
    }
}

// Flikar i ett steg eller tema: /course/Theme/99/tab/1900
function arFlik(url) {
    return /^\/course\/(step|theme)\/\d+\/tab\/\d+$/.test(nyckel(url));
}

// Vilket steg eller tema en adress hör till: "theme/99"
function kursId(url) {
    const m = nyckel(url).match(/^\/course\/(step|theme)\/(\d+)/);
    return m ? m[1] + "/" + m[2] : "";
}

// Läser stegen och temana, alla deras flikar, och veckans uppgifter i dem.
// visa(text) får lägesrapporter. Ger tillbaka { sidor, kurser, uppgifter, veckor }.
export async function hamtaKursmaterial(visa) {
    const veckor = aktuellaVeckor();
    const sett = new Set();
    const lista = [];
    data.portal.kurser.forEach(function (k) {
        if (!sett.has(nyckel(k.url))) {
            sett.add(nyckel(k.url));
            lista.push({ url: k.url, titel: k.titel });
        }
    });

    // 1. Sidorna i menyn
    const forsta = await begarManga(lista.slice(0, MAX_KURSER).map(function (k) { return k.url; }), function (klara, totalt) {
        visa("Läser steg och teman i portalen … " + klara + " av " + totalt);
    });

    // 2. Flikarna i dem (t.ex. Teknik, Historia, 2C), som inte redan lästs
    const perKurs = new Map();
    forsta.forEach(function (s) {
        const kursnamn = htmlTillText(s.html).split("\n")[0] || "";
        lankarIHtml(s.html).forEach(function (l) {
            // Bara flikar i samma steg eller tema (stegsidor länkar också till andra steg)
            if (!arFlik(l.url) || kursId(l.url) !== kursId(s.url) || sett.has(nyckel(l.url))) return;
            if (ONODIGA_FLIKAR.test(l.titel.trim())) return;
            sett.add(nyckel(l.url));
            if (!perKurs.has(kursId(s.url))) perKurs.set(kursId(s.url), []);
            perKurs.get(kursId(s.url)).push({ url: l.url, titel: (kursnamn ? kursnamn + " – " : "") + l.titel });
        });
    });
    // Turas om mellan kurserna, så att alla kurser hinner läsas om taket nås
    const flikar = [];
    for (let i = 0, fler = true; fler; i++) {
        fler = false;
        perKurs.forEach(function (lista) {
            if (lista[i]) {
                flikar.push(lista[i]);
                fler = true;
            }
        });
    }
    const plats = Math.max(0, MAX_SIDOR - forsta.length);
    const hoppadeOver = flikar.length - Math.min(plats, flikar.length) + Math.max(0, lista.length - MAX_KURSER);
    const andra = await begarManga(flikar.slice(0, plats).map(function (f) { return f.url; }),
        function (klara, totalt) { visa("Läser flikarna i stegen och temana … " + klara + " av " + totalt); });

    // 3. Veckans uppgifter i "Lärandemål och uppgifter"
    const resultat = [];
    const uppgiftsLankar = [];
    const index = []; // alla uppgifter på de lästa sidorna, bara rubrik och adress
    forsta.concat(andra).forEach(function (s) {
        const kand = lista.concat(flikar).find(function (k) { return nyckel(k.url) === nyckel(s.url); });
        const text = htmlTillText(s.html);
        lankarIHtml(s.html).forEach(function (l) {
            if (/\/task\/\d+/i.test(l.url) && !index.some(function (x) { return nyckel(x.url) === nyckel(l.url); })) {
                index.push({ url: l.url, titel: l.titel, kurs: (kand && kand.titel) || "" });
            }
        });
        const aktuella = lankarIHtml(s.html).filter(function (l) {
            return /\/task\/\d+/i.test(l.url) && arAktuell(l.titel, veckor);
        });
        resultat.push({
            url: s.url,
            titel: (kand && kand.titel) || text.split("\n")[0] || s.url,
            text: text.slice(0, KURS_TECKEN),
            uppgifter: aktuella.map(function (l) { return { url: l.url, titel: l.titel, text: "" }; })
        });
        aktuella.forEach(function (l) {
            if (!uppgiftsLankar.some(function (x) { return nyckel(x) === nyckel(l.url); })) uppgiftsLankar.push(l.url);
        });
    });

    const lankar = uppgiftsLankar.slice(0, MAX_UPPGIFTER);
    const uppgiftssidor = await begarManga(lankar, function (klara, totalt) {
        visa("Läser uppgifterna för v. " + veckor.join(" och ") + " … " + klara + " av " + totalt);
    });
    uppgiftssidor.forEach(function (s) {
        const text = htmlTillText(s.html).slice(0, UPPGIFT_TECKEN);
        resultat.forEach(function (k) {
            k.uppgifter.forEach(function (u) { if (nyckel(u.url) === nyckel(s.url)) u.text = text; });
        });
    });

    // Spara bara sidor som har uppgifter för veckorna, så att webbläsarens minne räcker
    const medUppgifter = resultat.filter(function (k) { return k.uppgifter.length > 0; });
    data.portal.kursmaterial = {
        hamtad: new Date().toISOString(),
        veckor: veckor,
        lastaSidor: resultat.length,
        lasta: resultat.map(function (k) { return k.titel; }),
        hoppadeOver: hoppadeOver,
        kurser: medUppgifter,
        index: index.slice(0, 1500)
    };
    fyllKortMedKursmaterial();
    spara();
    return { sidor: resultat.length, hoppadeOver: hoppadeOver, kurser: medUppgifter.length, uppgifter: uppgiftssidor.length, veckor: veckor };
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
// Orden i en rubrik, utan veckonummer och småord: "v. 50: All I want for Christmas" → all, want, for, christmas
function ord(text) {
    return (text || "").toLowerCase()
        .replace(/\bv(?:ecka|\.)?\s*\d{1,2}(?:\s*[-–]\s*\d{1,2})?\b/g, " ")
        .split(/[^a-zåäöéèàüç0-9]+/)
        .filter(function (w) { return w.length >= 2 && !/^\d+$/.test(w); });
}

// Den uppgift i portalen vars rubrik bäst stämmer med kortets titel, eller null.
// Kräver att nästan alla ord i den kortare rubriken finns i den längre.
// Uppgifter märkta med andra veckor än veckorna (t.ex. "Ws v.21") räknas inte.
export function hittaKursuppgift(titel, index, veckor = aktuellaVeckor()) {
    const a = ord(titel);
    if (a.length === 0) return null;
    let basta = null;
    let bastaPoang = 0;
    index.forEach(function (k) {
        const egna = veckorIRubrik(k.titel);
        if (egna.length > 0 && !egna.some(function (v) { return veckor.includes(v); })) return;
        const b = ord(k.titel);
        if (b.length === 0) return;
        const kort = a.length <= b.length ? a : b;
        const lang = a.length <= b.length ? b : a;
        const gemensamma = kort.filter(function (w) { return lang.includes(w); }).length;
        const poang = gemensamma / kort.length;
        // Rubriker med ett enda ord ("Prov") måste vara exakt lika
        if (kort.length < 2 && a.join(" ") !== b.join(" ")) return;
        if (gemensamma >= Math.min(2, kort.length) && poang >= 0.8 && poang > bastaPoang) {
            basta = k;
            bastaPoang = poang;
        }
    });
    return basta;
}

// Ger true om något kort ändrades.
export function fyllKortMedKursmaterial() {
    let andrat = false;
    const lasta = kursuppgifter();
    const km = data.portal && data.portal.kursmaterial;
    const index = (km && km.index) || [];
    const veckor = (km && km.veckor) || aktuellaVeckor();
    data.uppgifter.forEach(function (u) {
        // Ta bort kopplingar som planeraren gjort själv till uppgifter för andra veckor
        // (inte länkar som eleven valt eller som kom från arbetsgången med text)
        const fore = u.lankar.length;
        u.lankar = u.lankar.filter(function (l) {
            if (l.vald || l.text) return true;
            const k = index.find(function (x) { return nyckel(x.url) === nyckel(l.url); });
            if (!k || !(l.auto || l.titel.endsWith(k.titel))) return true;
            const egna = veckorIRubrik(k.titel);
            return egna.length === 0 || egna.some(function (v) { return veckor.includes(v); });
        });
        if (u.lankar.length !== fore) andrat = true;

        // Kort utan länk till en uppgift i portalen: leta upp uppgiften på rubriken
        const harUppgiftslank = u.lankar.some(function (l) { return /\/task\/\d+/i.test(l.url); });
        if (!harUppgiftslank && index.length > 0) {
            const k = hittaKursuppgift(u.titel, index, veckor);
            if (k) {
                u.lankar.unshift({ url: k.url, titel: (k.kurs ? k.kurs + ": " : "") + k.titel, text: "", auto: true });
                andrat = true;
            }
        }
        u.lankar.forEach(function (l) {
            if (l.text) return;
            const k = lasta.find(function (x) { return nyckel(x.url) === nyckel(l.url); });
            if (k) {
                l.text = k.text;
                u.quiz = [];
                andrat = true;
            }
        });
    });
    return andrat;
}
