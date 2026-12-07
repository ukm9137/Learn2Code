// ===== script.js =====
// Huvudprogrammet: flikarna, veckovyn och formuläret för att lägga till läxor och prov.

import {
    data, spara, ladda, fyllIUppgift, hittaUppgift, CHECKLISTA,
    idag, snyggtDatum, laggTillDagar, dagarKvar, skapaPlanForProv, forlopp, materialText
} from "./data.js";
import { initKlistra } from "./klistra.js";
import { oppnaQuiz } from "./quiz.js";
import { initAI, valjUppgift } from "./ai.js";
import { kanHamta, hamtaMaterial } from "./material.js";
import { harKurser, hamtaKursmaterial, kursuppgifter, fyllKortMedKursmaterial } from "./kurser.js";
import { tolkaInsamling, arInsamling, importeraInsamling, plockaUtUppgifter, sidnamn } from "./portal.js";
import { felText } from "./claude.js";

// Hjälpfunktion: skapa ett HTML-element med text och klass
function el(tagg, text, klass) {
    const e = document.createElement(tagg);
    if (text !== undefined && text !== null) e.textContent = text;
    if (klass) e.className = klass;
    return e;
}

function knapp(text, klick, klass) {
    const b = el("button", text, klass);
    b.type = "button";
    b.onclick = klick;
    return b;
}

// ===================== FLIKAR =====================

function visaVy(namn) {
    document.querySelectorAll(".vy").forEach(function (v) { v.hidden = v.id !== namn; });
    document.querySelectorAll(".flik").forEach(function (f) {
        f.classList.toggle("aktiv", f.dataset.vy === namn);
    });
}

document.querySelectorAll(".flik").forEach(function (f) {
    f.onclick = function () { visaVy(f.dataset.vy); };
});

// ===================== VECKAN =====================

// Vilka utfällda delar (<details>) som är öppna, så att de förblir öppna när sidan ritas om
let oppnaDelar = new Set();

function utfallbar(u, namn, rubrik, klass) {
    const d = el("details", null, klass);
    d.dataset.nyckel = u.id + "-" + namn;
    d.open = oppnaDelar.has(d.dataset.nyckel);
    d.appendChild(el("summary", rubrik));
    return d;
}

function ritaVeckan() {
    oppnaDelar = new Set(Array.from(document.querySelectorAll("details[open][data-nyckel]"))
        .map(function (d) { return d.dataset.nyckel; }));
    ritaPortalKort();
    const lista = document.getElementById("veckolista");
    const ovriga = document.getElementById("ovrigaLista");
    lista.innerHTML = "";
    ovriga.innerHTML = "";

    const start = idag();
    const slut = laggTillDagar(start, 7);
    const sorterade = data.uppgifter.slice().sort(function (a, b) { return a.datum.localeCompare(b.datum); });
    const veckans = sorterade.filter(function (u) { return u.datum >= start && u.datum <= slut; });
    const andra = sorterade.filter(function (u) { return u.datum < start || u.datum > slut; });

    if (veckans.length === 0) {
        const tom = el("div", null, "kort tom");
        tom.appendChild(el("p", "Inga läxor eller prov de närmaste 7 dagarna."));
        tom.appendChild(knapp("➕ Lägg till", function () { visaVy("lagg-till"); }));
        lista.appendChild(tom);
    }

    // Gruppera per dag
    let forraDatum = "";
    veckans.forEach(function (u) {
        if (u.datum !== forraDatum) {
            const kvar = dagarKvar(u.datum);
            const narText = kvar === 0 ? "idag" : kvar === 1 ? "imorgon" : "om " + kvar + " dagar";
            lista.appendChild(el("h2", snyggtDatum(u.datum) + " · " + narText, "dagrubrik"));
            forraDatum = u.datum;
        }
        lista.appendChild(ritaKort(u));
    });

    document.getElementById("senareKort").hidden = andra.length === 0;
    andra.forEach(function (u) { ovriga.appendChild(ritaKort(u)); });
}

// Ritar ett kort för en läxa eller ett prov
function ritaKort(u) {
    const kort = el("article", null, "kort uppgift " + (u.typ === "prov" ? "prov" : "laxa"));

    // --- Rubrik ---
    const topp = el("div", null, "kort-topp");
    // Etiketten är en knapp: ett klick byter mellan läxa och prov
    const typKnapp = el("button", (u.typ === "prov" ? "🎯 PROV" : "📘 Läxa") + " ⇄", "etikett typ-knapp");
    typKnapp.type = "button";
    typKnapp.title = u.typ === "prov" ? "Byt till läxa" : "Byt till prov";
    typKnapp.onclick = function () {
        u.typ = u.typ === "prov" ? "läxa" : "prov";
        u.checklista = {};
        if (u.typ === "prov") skapaPlanForProv(u);
        else u.plan = [];
        spara();
    };
    topp.appendChild(typKnapp);
    if (u.amne) topp.appendChild(el("span", u.amne, "amne"));
    topp.appendChild(el("span", snyggtDatum(u.datum), "kort-datum"));
    kort.appendChild(topp);
    kort.appendChild(el("h3", u.titel || "(utan titel)"));

    // --- Förloppsstapel ---
    const procent = forlopp(u);
    const stapel = el("div", null, "progress");
    const fyllning = el("div");
    fyllning.style.width = procent + "%";
    stapel.appendChild(fyllning);
    kort.appendChild(stapel);

    // --- Material ---
    if (u.beskrivning || u.kallUrl) {
        const mat = utfallbar(u, "material", "📄 Material");
        if (u.kallUrl) mat.appendChild(lank(u.kallUrl, "Öppna i portalen"));
        if (u.beskrivning) mat.appendChild(el("div", u.beskrivning, "beskrivning"));
        kort.appendChild(mat);
    }

    // --- Länkar ---
    if (u.lankar.length > 0) {
        const lankDel = utfallbar(u, "lankar", "🔗 Länkar (" + u.lankar.length + ")");
        const ul = el("ul", null, "lankar");
        u.lankar.forEach(function (l) {
            const li = el("li");
            li.appendChild(lank(l.url, l.titel || l.url));
            if (l.text) li.appendChild(el("span", " ✓ text tillagd", "tips"));
            ul.appendChild(li);
        });
        lankDel.appendChild(ul);
        kort.appendChild(lankDel);
    }

    // --- Studieplan (prov) ---
    if (u.plan.length > 0) {
        const klara = u.plan.filter(function (r) { return r.klar; }).length;
        const planDel = utfallbar(u, "plan", "🗓️ Studieplan (" + klara + "/" + u.plan.length + ")");
        u.plan.forEach(function (rad) {
            const text = snyggtDatum(rad.datum) + " – " + rad.uppgift;
            const rutan = kryssruta(text, rad.klar, function (v) { rad.klar = v; spara(); });
            if (rad.datum === idag()) rutan.classList.add("idag");
            planDel.appendChild(rutan);
        });
        kort.appendChild(planDel);
    }

    // --- Checklista ---
    const check = el("div", null, "checklista");
    (CHECKLISTA[u.typ] || []).forEach(function (p) {
        check.appendChild(kryssruta(p[1], !!u.checklista[p[0]], function (v) {
            u.checklista[p[0]] = v;
            spara();
        }));
    });
    kort.appendChild(check);

    // --- Plugglogg ---
    kort.appendChild(ritaPlugglogg(u));

    // --- Knappar ---
    const knappar = el("div", null, "rad knapprad");
    const senaste = u.quizResultat[u.quizResultat.length - 1];
    const quizText = "🧠 Quiz" + (senaste ? " (senast " + senaste.ratt + "/" + senaste.antal + ")" : "");
    knappar.appendChild(knapp(quizText, function () { oppnaQuiz(u); }));
    knappar.appendChild(knapp("💬 Plugghjälp", function () { valjUppgift(u.id); visaVy("ai"); }));
    const index = (data.portal && data.portal.kursmaterial && data.portal.kursmaterial.index) || [];
    if (index.length > 0 && !u.lankar.some(function (l) { return /\/task\/\d+/i.test(l.url); })) {
        const valj = knapp("🔗 Välj uppgift", function () { valjUppgiftIPortalen(u); }, "sekundar");
        valj.title = "Koppla kortet till en uppgift i portalen, så kan materialet hämtas";
        knappar.appendChild(valj);
    }
    if (kanHamta(u)) {
        const hamta = knapp("📥 Hämta material", async function () {
            hamta.disabled = true;
            hamta.textContent = "📥 Hämtar …";
            try {
                const r = await hamtaMaterial(u);
                alert(r.hamtade > 0
                    ? "Hämtade text från " + r.hamtade + " av " + r.fragade + " sidor i portalen."
                    : "Hittade ingen text på sidorna. Öppna länken och klistra in texten själv.");
            } catch (fel) {
                alert(fel.message);
            }
            ritaVeckan();
        }, "sekundar");
        hamta.title = "Läs uppgiftens sidor i portalen, så får quiz och plugghjälp mer att gå på";
        knappar.appendChild(hamta);
    }
    knappar.appendChild(knapp("✏️ Ändra", function () { redigera(u); }, "sekundar"));
    knappar.appendChild(knapp("🗑️", function () {
        if (confirm("Ta bort \"" + u.titel + "\"?")) {
            data.uppgifter = data.uppgifter.filter(function (x) { return x.id !== u.id; });
            spara();
        }
    }, "sekundar"));
    kort.appendChild(knappar);

    return kort;
}

function ritaPlugglogg(u) {
    const totalt = u.plugglogg.reduce(function (s, p) { return s + p.minuter; }, 0);
    const del = utfallbar(u, "logg", "⏱️ Plugglogg (" + totalt + " min)", "plugglogg");

    const ul = el("ul");
    u.plugglogg.forEach(function (p) {
        ul.appendChild(el("li", snyggtDatum(p.datum) + ": " + p.minuter + " min – " + p.vad + " " + "⭐".repeat(p.kansla)));
    });
    del.appendChild(ul);

    // Formulär för att logga pluggande
    const rad = el("div", null, "rad logg-rad");
    const minuter = el("input");
    minuter.type = "number";
    minuter.min = "5";
    minuter.step = "5";
    minuter.value = "20";
    minuter.title = "Minuter";
    const vad = el("input");
    vad.placeholder = "Vad gjorde du?";
    const kansla = el("select");
    kansla.title = "Hur kändes det?";
    for (let i = 1; i <= 5; i++) {
        const o = el("option", i + " ⭐");
        o.value = i;
        if (i === 3) o.selected = true;
        kansla.appendChild(o);
    }
    rad.appendChild(minuter);
    rad.appendChild(vad);
    rad.appendChild(kansla);
    rad.appendChild(knapp("Logga", function () {
        const min = Number(minuter.value);
        if (!min || min <= 0) return;
        u.plugglogg.push({ datum: idag(), minuter: min, vad: vad.value.trim() || "pluggade", kansla: Number(kansla.value) });
        spara();
    }));
    del.appendChild(rad);
    return del;
}

function kryssruta(text, ikryssad, naerAndrad) {
    const label = el("label", null, "kryss" + (ikryssad ? " klar" : ""));
    const ruta = el("input");
    ruta.type = "checkbox";
    ruta.checked = ikryssad;
    ruta.onchange = function () { naerAndrad(ruta.checked); };
    label.appendChild(ruta);
    label.appendChild(el("span", text));
    return label;
}

function lank(url, text) {
    const a = el("a", text);
    // Bara riktiga webbadresser blir klickbara (inte t.ex. "javascript:")
    if (/^https?:\/\//i.test(url)) a.href = url;
    a.target = "_blank";
    a.rel = "noopener";
    return a;
}

// ===================== FRÅN KUNSKAPSPORTEN =====================

function ritaPortalKort() {
    const plats = document.getElementById("portalKort");
    plats.innerHTML = "";
    const p = data.portal;
    if (!p) return;

    const kort = el("section", null, "kort portal");
    const hamtad = new Date(p.hamtad);
    kort.appendChild(el("h2", "📥 Från Kunskapsporten"));
    kort.appendChild(el("p", "Hämtat " + hamtad.toLocaleString("sv-SE", { dateStyle: "medium", timeStyle: "short" }) +
        (p.fel.length ? " · " + p.fel.length + " del(ar) gick inte att läsa" : ""), "tips"));

    p.sidor.forEach(function (s, i) {
        const rubrik = sidnamn(s.sida) + (s.etikett ? " – " + s.etikett : "") + (s.procent ? " (" + s.procent + ")" : "");
        const del = utfallbar({ id: "portal" }, "sida" + i, "📄 " + rubrik);
        del.appendChild(el("div", s.text || "(tom)", "beskrivning"));
        if (s.lankar.length > 0) {
            const ul = el("ul", null, "lankar");
            s.lankar.forEach(function (l) {
                const li = el("li");
                li.appendChild(lank(l.url, l.titel));
                ul.appendChild(li);
            });
            del.appendChild(ul);
        }
        kort.appendChild(del);
    });

    kort.appendChild(ritaKursdel());

    const status = el("p", null, "tips");
    const knappar = el("div", null, "rad knapprad");
    const plocka = knapp("🔎 Plocka ut läxor och prov", async function () {
        plocka.disabled = true;
        status.textContent = "Läser loggboken… det tar en liten stund.";
        try {
            const r = await plockaUtUppgifter();
            if (r.nya === 0) {
                status.textContent = "Inga nya läxor eller prov hittades" + (r.redanFanns ? " (" + r.redanFanns + " fanns redan)." : ".");
                plocka.disabled = false;
            } else {
                alert(r.nya + " nya läxor och prov lades till." +
                    (r.redanFanns ? " " + r.redanFanns + " fanns redan." : "") +
                    " Kontrollera dem och ändra om något blev fel.");
            }
        } catch (fel) {
            status.textContent = "⚠️ " + felText(fel);
            plocka.disabled = false;
        }
    });
    knappar.appendChild(plocka);
    knappar.appendChild(knapp("🗑️ Ta bort hämtningen", function () {
        if (confirm("Ta bort det som hämtats från Kunskapsporten? Läxor och prov som lagts till finns kvar.")) {
            data.portal = null;
            spara();
        }
    }, "sekundar"));
    kort.appendChild(knappar);
    kort.appendChild(status);
    kort.appendChild(el("p", "🔒 Bara texten om läxor och prov i arbetsgången, veckoplaneringen och veckans kursuppgifter skickas till Claude, och bara när du trycker på knappen. Mål och bedömningar stannar i webbläsaren.", "tips"));
    plats.appendChild(kort);
}

// ----- Koppla ett kort till en uppgift i portalen för hand -----

function valjUppgiftIPortalen(u) {
    const dialog = document.getElementById("valjDialog");
    const sok = document.getElementById("valjSok");
    const lista = document.getElementById("valjLista");
    const index = data.portal.kursmaterial.index;
    document.getElementById("valjFor").textContent = "Kortet: " + u.titel + (u.amne ? " (" + u.amne + ")" : "");

    function visa() {
        const ord = sok.value.toLowerCase().split(/\s+/).filter(Boolean);
        const traffar = index.filter(function (k) {
            const text = (k.kurs + " " + k.titel).toLowerCase();
            return ord.every(function (w) { return text.includes(w); });
        });
        lista.innerHTML = "";
        if (traffar.length === 0) lista.appendChild(el("li", "Ingen uppgift matchar. Prova färre ord.", "tips"));
        traffar.slice(0, 80).forEach(function (k) {
            const li = el("li");
            li.appendChild(knapp((k.kurs ? k.kurs + ": " : "") + k.titel, function () {
                const last = kursuppgifter().find(function (x) { return x.url.toLowerCase() === k.url.toLowerCase(); });
                u.lankar.unshift({ url: k.url, titel: (k.kurs ? k.kurs + ": " : "") + k.titel, text: last ? last.text : "", vald: true });
                u.quiz = [];
                dialog.close();
                spara();
            }));
            lista.appendChild(li);
        });
        if (traffar.length > 80) lista.appendChild(el("li", "… och " + (traffar.length - 80) + " till. Skriv fler ord.", "tips"));
    }

    // Börja med ämnet som sökord, om det ger träffar
    const amne = (u.amne || "").split(/\s+/)[0].toLowerCase();
    sok.value = amne && index.some(function (k) { return k.kurs.toLowerCase().includes(amne); }) ? amne : "";
    sok.oninput = visa;
    document.getElementById("valjStang").onclick = function () { dialog.close(); };
    visa();
    dialog.showModal();
    sok.focus();
}

// ----- Kursmaterial: steg och teman i portalen -----

let kursStatus = "";
let laserKurser = false;

function visaKursStatus(text) {
    kursStatus = text;
    const p = document.getElementById("kursStatus");
    if (p) p.textContent = text;
}

async function lasKurser() {
    if (laserKurser || !harKurser()) return;
    laserKurser = true;
    ritaVeckan();
    visaKursStatus("Läser steg och teman i portalen … rör inte portalfliken.");
    try {
        const r = await hamtaKursmaterial(visaKursStatus);
        visaKursStatus("Klart! " + r.sidor + " sidor i stegen och temana lästa" +
            (r.hoppadeOver ? " (" + r.hoppadeOver + " fick inte plats)" : "") + ". " + r.uppgifter + " uppgifter för v. " +
            r.veckor.join(" och ") + " hittades." + (r.uppgifter ? " Tryck 🔎 Plocka ut läxor och prov." : ""));
    } catch (fel) {
        visaKursStatus("⚠️ " + fel.message);
    }
    laserKurser = false;
    ritaVeckan();
}

function ritaKursdel() {
    const p = data.portal;
    const del = el("div");
    const km = p.kursmaterial;
    if (km) {
        const antal = km.kurser.reduce(function (n, k) { return n + k.uppgifter.length; }, 0);
        const lista = utfallbar({ id: "portal" }, "kurser", "📚 Kursmaterial för v. " + km.veckor.join(" och ") +
            " (" + antal + " uppgifter)");
        if (km.lastaSidor) {
            lista.appendChild(el("p", km.lastaSidor + " sidor i stegen och temana lästes" +
                (km.hoppadeOver ? ", " + km.hoppadeOver + " fick inte plats" : "") +
                ". Här syns de som har uppgifter märkta med veckans nummer.", "tips"));
        }
        if (km.lasta) {
            const lastaDel = el("details");
            lastaDel.appendChild(el("summary", "Vilka sidor lästes?"));
            lastaDel.appendChild(el("p", km.lasta.join(" · "), "tips"));
            lista.appendChild(lastaDel);
        }
        km.kurser.forEach(function (k) {
            const rubrik = el("p");
            rubrik.appendChild(lank(k.url, k.titel));
            lista.appendChild(rubrik);
            const ul = el("ul", null, "lankar");
            k.uppgifter.forEach(function (u) {
                const li = el("li");
                li.appendChild(lank(u.url, u.titel));
                li.appendChild(el("span", u.text ? " ✓ läst" : " (kunde inte läsas)", "tips"));
                ul.appendChild(li);
            });
            lista.appendChild(ul);
        });
        del.appendChild(lista);
    }
    if (harKurser()) {
        const rad = el("div", null, "rad knapprad");
        const knappen = knapp(km ? "📚 Läs kurserna igen" : "📚 Läs kurserna", lasKurser, "sekundar");
        knappen.disabled = laserKurser;
        knappen.title = "Läs dina steg och teman i portalen och veckans uppgifter i dem";
        rad.appendChild(knappen);
        del.appendChild(rad);
    } else {
        del.appendChild(el("p", "Hämtningen innehåller inga länkar till steg och teman. Kör bokmärket v11 eller senare.", "tips"));
    }
    const status = el("p", kursStatus, "tips");
    status.id = "kursStatus";
    del.appendChild(status);
    return del;
}

// Tar emot det bokmärket hämtat. Ger true om texten var en insamling.
function taEmotInsamling(text) {
    const insamling = tolkaInsamling(text);
    if (!insamling) return false;
    try {
        importeraInsamling(insamling);
    } catch (fel) {
        alert("Loggboken kunde inte sparas i webbläsaren (" + fel.name + "). Försök igen eller ta bort gamla uppgifter.");
        return true;
    }
    visaVy("veckan");
    window.scrollTo(0, 0);
    return true;
}

// Bokmärkets knapp "Provplaneraren" öppnar planeraren i en ny flik.
// Planeraren säger "redo" till portalfliken och tar emot loggboken därifrån.
// Bara meddelanden från Kunskapsportens adress tas emot.
const PORTALENS_URSPRUNG = "https://portal.kunskapsskolan.se";
if (window.opener) {
    window.addEventListener("message", function (e) {
        if (e.origin !== PORTALENS_URSPRUNG || typeof e.data !== "string") return;
        if (taEmotInsamling(e.data) && e.source) {
            e.source.postMessage("ks-planerare-mottaget", e.origin);
            lasKurser(); // läs veckans kursmaterial direkt, medan portalfliken är öppen
        }
    });
    try {
        window.opener.postMessage("ks-planerare-redo", PORTALENS_URSPRUNG);
    } catch {
        // Planeraren öppnades inte från portalen
    }
}

// Quizet ber om att få öppna en uppgift i formuläret när materialet inte räcker
document.addEventListener("redigera-uppgift", function (e) {
    const u = hittaUppgift(e.detail);
    if (u) redigera(u);
});

// Ctrl+V var som helst på sidan (utom i textfält)
document.addEventListener("paste", function (e) {
    const t = e.target;
    if (t.closest && t.closest("input, textarea, [contenteditable]")) return;
    const text = e.clipboardData.getData("text/plain");
    if (taEmotInsamling(text)) {
        e.preventDefault();
    } else if (text.trim()) {
        // Vanlig text: hjälp eleven till rätt ruta
        visaVy("lagg-till");
        document.getElementById("klistraRuta").focus();
    }
});

// Släppa en fil (från bokmärkets "Ladda ner fil" eller en export) på sidan
document.addEventListener("dragover", function (e) { e.preventDefault(); });
document.addEventListener("drop", async function (e) {
    e.preventDefault();
    const fil = e.dataTransfer.files[0];
    if (fil) await lasFil(fil);
});

async function lasFil(fil) {
    let obj;
    try {
        obj = JSON.parse(await fil.text());
    } catch {
        alert("Filen kunde inte läsas. Välj en fil från bokmärket eller en export från planeraren.");
        return;
    }
    if (arInsamling(obj)) {
        importeraInsamling(obj);
        visaVy("veckan");
        return;
    }
    if (!Array.isArray(obj.uppgifter)) {
        alert("Filen kunde inte läsas. Välj en fil från bokmärket eller en export från planeraren.");
        return;
    }
    if (!confirm("Ersätta alla uppgifter med de " + obj.uppgifter.length + " i filen?")) return;
    data.uppgifter = obj.uppgifter.map(fyllIUppgift);
    spara();
}

// ----- Kopiera veckans underlag -----

document.getElementById("kopieraVeckan").onclick = async function () {
    const start = idag();
    const slut = laggTillDagar(start, 7);
    const veckans = data.uppgifter
        .filter(function (u) { return u.datum >= start && u.datum <= slut; })
        .sort(function (a, b) { return a.datum.localeCompare(b.datum); });

    if (veckans.length === 0) {
        alert("Det finns inga läxor eller prov de närmaste 7 dagarna.");
        return;
    }

    let text = "VECKANS UNDERLAG " + snyggtDatum(start) + " – " + snyggtDatum(slut) + "\n\n";
    veckans.forEach(function (u) {
        text += materialText(u) + "\n------------------------------\n\n";
    });

    try {
        await navigator.clipboard.writeText(text);
        alert("Veckans underlag är kopierat. Klistra in det där du vill, t.ex. i ett dokument.");
    } catch {
        // Om kopieringen inte är tillåten visas texten så att man kan kopiera själv
        const dialog = document.getElementById("quizDialog");
        const innehall = document.getElementById("quizInnehall");
        innehall.innerHTML = "";
        const ruta = el("textarea", text);
        ruta.rows = 20;
        innehall.appendChild(ruta);
        innehall.appendChild(knapp("Stäng", function () { dialog.close(); }, "sekundar"));
        dialog.showModal();
        ruta.select();
    }
};

// ----- Exportera och importera -----

document.getElementById("exportera").onclick = function () {
    // API-nyckeln tas inte med i filen
    const fil = JSON.stringify({ uppgifter: data.uppgifter }, null, 2);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([fil], { type: "application/json" }));
    a.download = "provplanerare-" + idag() + ".json";
    a.click();
    URL.revokeObjectURL(a.href);
};

document.getElementById("importera").onchange = async function (e) {
    const fil = e.target.files[0];
    if (fil) await lasFil(fil);
    e.target.value = "";
};

// ===================== LÄGG TILL / ÄNDRA =====================

const falt = {
    id: document.getElementById("redigeraId"),
    typ: document.getElementById("typ"),
    amne: document.getElementById("amne"),
    datum: document.getElementById("datum"),
    titel: document.getElementById("titel"),
    kallUrl: document.getElementById("kallUrl"),
    beskrivning: document.getElementById("beskrivning"),
    omraden: document.getElementById("omraden")
};
const klistraRuta = document.getElementById("klistraRuta");

// Länkarna i formuläret medan man redigerar
let formLankar = [];

falt.typ.onchange = function () {
    document.getElementById("provFalt").hidden = falt.typ.value !== "prov";
};

initKlistra(klistraRuta, function (forslag) {
    falt.titel.value = forslag.titel;
    falt.beskrivning.value = forslag.beskrivning;
    if (forslag.datum) falt.datum.value = forslag.datum;
    if (forslag.arProv) falt.typ.value = "prov";
    falt.typ.onchange();
    forslag.lankar.forEach(function (l) {
        if (!formLankar.some(function (f) { return f.url === l.url; })) formLankar.push(l);
    });
    ritaFormLankar();
}, taEmotInsamling);

function ritaFormLankar() {
    const ul = document.getElementById("lankLista");
    ul.innerHTML = "";
    formLankar.forEach(function (l, i) {
        const li = el("li");
        const topp = el("div", null, "rad");
        topp.appendChild(lank(l.url, l.titel || l.url));
        topp.appendChild(knapp("✖", function () { formLankar.splice(i, 1); ritaFormLankar(); }, "ta-bort"));
        li.appendChild(topp);

        const det = el("details");
        det.appendChild(el("summary", l.text ? "✓ Text tillagd (ändra)" : "Lägg till text från länken"));
        const ruta = el("textarea");
        ruta.rows = 4;
        ruta.placeholder = "Öppna länken, kopiera texten och klistra in här.";
        ruta.value = l.text;
        ruta.oninput = function () { l.text = ruta.value; };
        det.appendChild(ruta);
        li.appendChild(det);
        ul.appendChild(li);
    });
}

document.getElementById("laggTillLank").onclick = function () {
    const ny = document.getElementById("nyLank");
    const url = ny.value.trim();
    if (!/^https?:\/\//i.test(url)) {
        alert("Skriv en hel webbadress som börjar med https://");
        return;
    }
    formLankar.push({ url: url, titel: "", text: "" });
    ny.value = "";
    ritaFormLankar();
};

function rensaFormular() {
    falt.id.value = "";
    falt.typ.value = "läxa";
    falt.amne.value = "";
    falt.datum.value = "";
    falt.titel.value = "";
    falt.kallUrl.value = "";
    falt.beskrivning.value = "";
    falt.omraden.value = "";
    klistraRuta.textContent = "";
    formLankar = [];
    falt.typ.onchange();
    ritaFormLankar();
}

document.getElementById("rensaFormular").onclick = rensaFormular;

function redigera(u) {
    rensaFormular();
    falt.id.value = u.id;
    falt.typ.value = u.typ;
    falt.amne.value = u.amne;
    falt.datum.value = u.datum;
    falt.titel.value = u.titel;
    falt.kallUrl.value = u.kallUrl;
    falt.beskrivning.value = u.beskrivning;
    falt.omraden.value = u.omraden.join("\n");
    formLankar = u.lankar.map(function (l) { return Object.assign({}, l); });
    falt.typ.onchange();
    ritaFormLankar();
    visaVy("lagg-till");
}

document.getElementById("sparaUppgift").onclick = function () {
    if (!falt.titel.value.trim()) {
        alert("Skriv en titel.");
        return;
    }
    if (!falt.datum.value) {
        alert("Välj ett datum.");
        return;
    }

    let u = hittaUppgift(falt.id.value);
    if (!u) {
        u = fyllIUppgift({});
        data.uppgifter.push(u);
    }

    const materialAndrat = u.beskrivning !== falt.beskrivning.value ||
        JSON.stringify(u.lankar) !== JSON.stringify(formLankar);

    u.typ = falt.typ.value;
    u.amne = falt.amne.value.trim();
    u.datum = falt.datum.value;
    u.titel = falt.titel.value.trim();
    u.kallUrl = falt.kallUrl.value.trim();
    u.beskrivning = falt.beskrivning.value;
    u.lankar = formLankar;
    u.omraden = falt.typ.value === "prov"
        ? falt.omraden.value.split("\n").map(function (s) { return s.trim(); }).filter(Boolean)
        : [];

    if (u.typ === "prov") skapaPlanForProv(u);
    else u.plan = [];

    // Nytt material ger nya quizfrågor nästa gång
    if (materialAndrat) u.quiz = [];

    spara();
    rensaFormular();
    visaVy("veckan");
};

// Förslag på ämnen från de uppgifter som redan finns
function uppdateraAmnen() {
    const lista = document.getElementById("amnen");
    lista.innerHTML = "";
    const amnen = new Set(data.uppgifter.map(function (u) { return u.amne; }).filter(Boolean));
    amnen.forEach(function (a) {
        const o = el("option");
        o.value = a;
        lista.appendChild(o);
    });
}

// ===================== STARTA =====================

ladda();
// Rätta kopplingar mellan kort och kursuppgifter (t.ex. efter en ny version av planeraren)
if (data.portal && data.portal.kursmaterial && fyllKortMedKursmaterial()) spara();
// Studieplanerna räknas om varje dag, så att de börjar från idag
data.uppgifter.forEach(function (u) {
    if (u.typ === "prov" && u.datum >= idag()) skapaPlanForProv(u);
});

document.addEventListener("data-andrad", function () {
    ritaVeckan();
    uppdateraAmnen();
});

initAI();
ritaVeckan();
uppdateraAmnen();
