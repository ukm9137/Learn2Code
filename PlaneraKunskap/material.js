// ===== material.js =====
// Hämtar texten på uppgiftssidor i Kunskapsporten, så att quiz och plugghjälp har något att gå på.
// Planeraren kan inte själv läsa portalen. I stället ber den portalfliken, där bokmärket körts,
// att öppna sidorna och skicka tillbaka texten. Det fungerar bara i den flik som bokmärket öppnade.

import { spara } from "./data.js";
import { htmlTillText } from "./portal.js";

export const PORTAL = "https://portal.kunskapsskolan.se";
const MAX_SIDOR = 5;
const MAX_TECKEN = 15000;

export const INGEN_PORTALFLIK =
    "Portalfliken svarar inte. Kör bokmärket i Kunskapsporten och tryck Skicka till planeraren. " +
    "Tryck sedan 📥 Hämta material igen i planeraren som öppnas.";

// Länkar till portalen som ännu inte har någon text
function saknarText(u) {
    if (u.kallUrl && u.kallUrl.startsWith(PORTAL + "/") &&
        !u.lankar.some(function (l) { return l.url === u.kallUrl; })) {
        u.lankar.unshift({ url: u.kallUrl, titel: "Uppgiften i portalen", text: "" });
    }
    return u.lankar.filter(function (l) {
        return l.url.startsWith(PORTAL + "/") && !l.text;
    }).map(function (l) { return l.url; });
}

export function kanHamta(u) {
    const kall = u.kallUrl && u.kallUrl.startsWith(PORTAL + "/") &&
        !u.lankar.some(function (l) { return l.url === u.kallUrl && l.text; });
    return kall || u.lankar.some(function (l) { return l.url.startsWith(PORTAL + "/") && !l.text; });
}

// Hur mycket eget innehåll uppgiften har (titel, datum och ämne räknas inte)
export function materialMangd(u) {
    let n = (u.beskrivning || "").trim().length + u.omraden.join(" ").length;
    u.lankar.forEach(function (l) { n += (l.text || "").trim().length; });
    return n;
}

// Ger tillbaka { hamtade, fragade }. Kastar ett fel om portalfliken inte svarar.
export function hamtaMaterial(u) {
    const lankar = saknarText(u).slice(0, MAX_SIDOR);
    if (lankar.length === 0) return Promise.resolve({ hamtade: 0, fragade: 0 });
    if (!window.opener) return Promise.reject(new Error(INGEN_PORTALFLIK));

    return new Promise(function (klar, fel) {
        let kvitto = false;
        function sluta() {
            window.removeEventListener("message", lyssna);
            clearTimeout(kvittoTid);
            clearTimeout(slutTid);
        }
        function lyssna(e) {
            const d = e.data;
            if (e.origin !== PORTAL || e.source !== window.opener || !d || typeof d !== "object") return;
            if (d.typ === "ks-hamtar") {
                kvitto = true;
                return;
            }
            if (d.typ !== "ks-material" || !Array.isArray(d.sidor)) return;
            sluta();
            let hamtade = 0;
            d.sidor.forEach(function (s) {
                if (!s || typeof s.url !== "string" || typeof s.html !== "string") return;
                const l = u.lankar.find(function (x) { return x.url === s.url; });
                const text = htmlTillText(s.html).slice(0, MAX_TECKEN);
                if (l && text) {
                    l.text = text;
                    hamtade++;
                }
            });
            if (hamtade > 0) u.quiz = []; // gamla frågor byggde på för lite material
            spara();
            klar({ hamtade: hamtade, fragade: lankar.length });
        }
        window.addEventListener("message", lyssna);
        const kvittoTid = setTimeout(function () {
            if (!kvitto) {
                sluta();
                fel(new Error(INGEN_PORTALFLIK));
            }
        }, 3000);
        const slutTid = setTimeout(function () {
            sluta();
            fel(new Error("Portalen blev inte klar i tid. Försök igen."));
        }, 120000);
        try {
            window.opener.postMessage({ typ: "ks-hamta", lankar: lankar }, PORTAL);
        } catch {
            sluta();
            fel(new Error(INGEN_PORTALFLIK));
        }
    });
}
