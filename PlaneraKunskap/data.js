// ===== data.js =====
// Här finns all data och funktionerna som sparar den.
// Allt sparas i webbläsaren (localStorage). Inget skickas någonstans,
// förutom det du själv skickar till AI:n.

const NYCKEL = "provplanerare-v2";

// All data i programmet. Andra filer läser och ändrar i det här objektet.
export const data = {
    uppgifter: [],
    installningar: { apiNyckel: "", doljNamn: "" },
    portal: null // det senaste som hämtats med bokmärket från Kunskapsporten
};

// Saker som eleven kan bocka av, olika för läxor och prov
export const CHECKLISTA = {
    "läxa": [
        ["lastAllt", "Läst igenom materialet"],
        ["klar", "Gjort klart läxan"]
    ],
    "prov": [
        ["lastAllt", "Läst allt material"],
        ["gjortQuiz", "Klarat quiz med minst 80 %"],
        ["repeteratSvart", "Repeterat det som var svårt"],
        ["ovningsprov", "Gjort ett övningsprov"]
    ]
};

// ----- Spara och ladda -----

export function spara() {
    localStorage.setItem(NYCKEL, JSON.stringify(data));
    // Berätta för resten av programmet att något ändrats, så att sidan ritas om
    document.dispatchEvent(new Event("data-andrad"));
}

export function ladda() {
    const sparat = localStorage.getItem(NYCKEL);
    if (sparat) {
        const inlast = JSON.parse(sparat);
        data.uppgifter = (inlast.uppgifter || []).map(fyllIUppgift);
        data.installningar = Object.assign({ apiNyckel: "", doljNamn: "" }, inlast.installningar);
        data.portal = inlast.portal || null;
    } else {
        flyttaGammalData();
    }
}

// Den första versionen av planeraren sparade ett enda prov under "provplanerare".
// Den gamla datan blir en prov-uppgift i den nya versionen.
function flyttaGammalData() {
    const gammalt = localStorage.getItem("provplanerare");
    if (!gammalt) return;
    const g = JSON.parse(gammalt);
    if (!g.provdatum) return;
    data.uppgifter.push(fyllIUppgift({
        typ: "prov",
        titel: g.provnamn || "Prov",
        datum: g.provdatum,
        omraden: g.omraden || [],
        plan: g.plan || []
    }));
    localStorage.setItem(NYCKEL, JSON.stringify(data));
}

// Ser till att en uppgift har alla fält, även om några saknas
export function fyllIUppgift(u) {
    return Object.assign({
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        typ: "läxa",
        amne: "",
        titel: "",
        datum: idag(),
        kallUrl: "",
        beskrivning: "",
        lankar: [],
        omraden: [],
        plan: [],
        quiz: [],
        quizResultat: [],
        plugglogg: [],
        checklista: {}
    }, u);
}

export function hittaUppgift(id) {
    return data.uppgifter.find(function (u) { return u.id === id; });
}

// ----- Datum -----

// Gör om ett datum till texten "2026-12-07"
export function tillText(datum) {
    const ar = datum.getFullYear();
    const manad = String(datum.getMonth() + 1).padStart(2, "0");
    const dag = String(datum.getDate()).padStart(2, "0");
    return ar + "-" + manad + "-" + dag;
}

// Gör om "2026-12-07" till t.ex. "mån 7 dec"
export function snyggtDatum(text) {
    const datum = new Date(text + "T12:00:00");
    return datum.toLocaleDateString("sv-SE", { weekday: "short", day: "numeric", month: "short" });
}

export function idag() {
    return tillText(new Date());
}

// Datumet som ligger ett visst antal dagar efter ett annat datum
export function laggTillDagar(text, antal) {
    const datum = new Date(text + "T12:00:00");
    datum.setDate(datum.getDate() + antal);
    return tillText(datum);
}

// Hur många dagar det är från idag till ett datum
export function dagarKvar(text) {
    return Math.round((new Date(text + "T12:00:00") - new Date(idag() + "T12:00:00")) / 86400000);
}

// ----- Studieplan för prov -----
// Först läser man in varje område, sedan repeterar man allt,
// och sista dagen gör man ett övningsprov.

export function skapaPlanForProv(prov) {
    const omraden = prov.omraden.length > 0 ? prov.omraden : [prov.titel || "materialet"];

    // Alla dagar från idag till dagen före provet
    const dagar = [];
    let dag = idag();
    while (dag < prov.datum) {
        dagar.push(dag);
        dag = laggTillDagar(dag, 1);
    }
    if (dagar.length === 0) {
        prov.plan = [];
        return;
    }

    const uppgifter = [];
    omraden.forEach(function (omrade) { uppgifter.push("Läs och gör uppgifter om: " + omrade); });
    omraden.forEach(function (omrade) { uppgifter.push("Repetera: " + omrade); });
    uppgifter.push("Gör ett övningsprov på allt och kolla vad du behöver öva mer på");

    // Kom ihåg vad som redan var avbockat
    const klara = prov.plan.filter(function (r) { return r.klar; }).map(function (r) { return r.uppgift; });

    const perDag = Math.ceil(uppgifter.length / dagar.length);
    prov.plan = uppgifter.map(function (uppgift, index) {
        let dagNummer = Math.floor(index / perDag);
        if (index === uppgifter.length - 1) dagNummer = dagar.length - 1; // övningsprovet sist
        return { datum: dagar[dagNummer], uppgift: uppgift, klar: klara.includes(uppgift) };
    });
}

// ----- Hur långt har man kommit? -----

export function forlopp(u) {
    const punkter = CHECKLISTA[u.typ] || [];
    const klaraPunkter = punkter.filter(function (p) { return u.checklista[p[0]]; }).length;
    const klaraPlan = u.plan.filter(function (r) { return r.klar; }).length;
    const totalt = punkter.length + u.plan.length;
    return totalt === 0 ? 0 : Math.round(((klaraPunkter + klaraPlan) / totalt) * 100);
}

// ----- Allt material som text (till AI:n och "Kopiera veckans underlag") -----

export function materialText(u) {
    let text = "";
    text += (u.typ === "prov" ? "PROV" : "LÄXA") + ": " + u.titel + "\n";
    if (u.amne) text += "Ämne: " + u.amne + "\n";
    text += "Datum: " + snyggtDatum(u.datum) + " (" + u.datum + ")\n";
    if (u.kallUrl) text += "Portalen: " + u.kallUrl + "\n";
    if (u.omraden.length > 0) text += "Områden: " + u.omraden.join(", ") + "\n";
    if (u.beskrivning) text += "\nBeskrivning:\n" + u.beskrivning.trim() + "\n";
    if (u.lankar.length > 0) {
        text += "\nLänkar:\n";
        u.lankar.forEach(function (l) {
            text += "- " + (l.titel ? l.titel + ": " : "") + l.url + "\n";
            if (l.text) text += "  Text från länken:\n" + l.text.trim() + "\n";
        });
    }
    return text;
}
