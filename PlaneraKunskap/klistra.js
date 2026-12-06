// ===== klistra.js =====
// Tolkar text som eleven klistrat in från Kunskapsportalen (eller någon annan sida):
// plockar ut länkar, föreslår titel, datum och om det är ett prov.

const MANADER = ["januari", "februari", "mars", "april", "maj", "juni", "juli",
    "augusti", "september", "oktober", "november", "december"];

// Gör klistra-in-rutan redo. naerInklistrat(resultat) anropas efter varje inklistring.
// Om det som klistras in är från bokmärket anropas naerInsamling(text) i stället.
export function initKlistra(ruta, naerInklistrat, naerInsamling) {
    ruta.addEventListener("paste", function (e) {
        e.preventDefault();
        const html = e.clipboardData.getData("text/html");
        const text = e.clipboardData.getData("text/plain");

        if (naerInsamling && naerInsamling(text)) {
            ruta.textContent = "";
            return;
        }

        // Visa den rena texten i rutan
        ruta.textContent = text;

        naerInklistrat(tolka(text, html));
    });
}

// Gör om inklistrad text (och HTML om det finns) till förslag på en uppgift
export function tolka(text, html) {
    const rader = text.split("\n").map(function (r) { return r.trim(); }).filter(Boolean);

    return {
        titel: (rader[0] || "").slice(0, 120),
        beskrivning: rader.join("\n"),
        lankar: hittaLankar(text, html),
        datum: hittaDatum(text),
        arProv: /\bprov(et)?\b|\bdiagnos\b|\bförhör\b/i.test(text)
    };
}

// Letar upp länkar, både riktiga <a>-länkar i HTML och adresser som står i texten
function hittaLankar(text, html) {
    const lankar = [];

    function lagg(url, titel) {
        if (!/^https?:\/\//i.test(url)) return;
        if (lankar.some(function (l) { return l.url === url; })) return;
        lankar.push({ url: url, titel: (titel || "").trim().slice(0, 120), text: "" });
    }

    if (html) {
        const doc = new DOMParser().parseFromString(html, "text/html");
        doc.querySelectorAll("a[href]").forEach(function (a) {
            lagg(a.href, a.textContent);
        });
    }

    const adresser = text.match(/https?:\/\/[^\s<>"')\]]+/g) || [];
    adresser.forEach(function (url) { lagg(url.replace(/[.,;:!?]+$/, ""), ""); });

    return lankar;
}

// Letar efter ett datum i texten, t.ex. "2026-12-12", "12/12" eller "12 december".
// Ger tillbaka det första datumet som inte redan passerat, eller "" om inget hittas.
function hittaDatum(text) {
    const idag = new Date();
    idag.setHours(0, 0, 0, 0);
    const hittade = [];

    // 2026-12-12
    for (const m of text.matchAll(/\b(20\d\d)-(\d\d)-(\d\d)\b/g)) {
        hittade.push(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    }
    // 12/12 (dag/månad)
    for (const m of text.matchAll(/\b(\d{1,2})\/(\d{1,2})\b/g)) {
        hittade.push(narmasteDatum(Number(m[1]), Number(m[2]) - 1, idag));
    }
    // 12 december
    const manadMonster = new RegExp("\\b(\\d{1,2})\\s+(" + MANADER.join("|") + ")", "gi");
    for (const m of text.matchAll(manadMonster)) {
        hittade.push(narmasteDatum(Number(m[1]), MANADER.indexOf(m[2].toLowerCase()), idag));
    }

    const giltiga = hittade
        .filter(function (d) { return !isNaN(d) && d >= idag; })
        .sort(function (a, b) { return a - b; });
    if (giltiga.length === 0) return "";

    const d = giltiga[0];
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

// Ett datum utan år: välj i år, eller nästa år om det redan passerat
function narmasteDatum(dag, manad, idag) {
    if (manad < 0 || manad > 11 || dag < 1 || dag > 31) return new Date(NaN);
    const d = new Date(idag.getFullYear(), manad, dag);
    if (d < idag) d.setFullYear(d.getFullYear() + 1);
    return d;
}
