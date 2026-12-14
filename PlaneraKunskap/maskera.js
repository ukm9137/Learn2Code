// ===== maskera.js =====
// Tar bort personuppgifter ur texten INNAN den skickas till Claude,
// och sätter tillbaka dem i svaret, så att länkar och namn fungerar i planeraren.
//
// Det som byts ut:
//   - namn som eleven skrivit in under Inställningar  → [NAMN-1], [NAMN-2] …
//   - alla webbadresser (portalens uppgifts-id, Google-dokument) → [LÄNK-1] …
//   - GUID:er (id:n från portalen)                     → [ID-1] …
//   - e-postadresser                                   → [E-POST-1] …
//   - personnummer                                     → [PERSONNUMMER-1] …
//
// Claude ser bara platshållarna. Kartan mellan platshållare och riktiga värden
// stannar i webbläsaren.

const MONSTER = [
    // Skiljetecken direkt efter en adress hör inte till adressen.
    { typ: "LÄNK", re: /\bhttps?:\/\/[^\s<>"')\]]*[^\s<>"')\].,;:!?]/gi },
    { typ: "E-POST", re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g },
    { typ: "ID", re: /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi },
    { typ: "PERSONNUMMER", re: /\b(?:19|20)?\d{6}[-+]?\d{4}\b/g }
];

const BOKSTAV = "A-Za-zÅÄÖåäöÉéÜü";

const regexText = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Gör om inställningens text ("Anna, Anna Svensson") till en lista med namn. */
export function tolkaNamnlista(text) {
    return String(text || "")
        .split(/[\n,;]+/)
        .map((n) => n.trim())
        .filter((n) => n.length >= 2);
}

/**
 * Skapar en maskering för ett anrop.
 * @param {string[]} namn namn som aldrig får skickas
 * @returns {{ maskera: (t: string) => string, aterstall: (t: string) => string, antal: () => number }}
 */
export function skapaMaskering(namn = []) {
    const tillPlatshallare = new Map(); // "typ\u0000värde" → platshållare
    const tillVarde = new Map();        // platshållare → värde
    const raknare = {};

    const platshallare = (typ, varde, nyckel = varde) => {
        const k = typ + "\u0000" + nyckel;
        if (!tillPlatshallare.has(k)) {
            raknare[typ] = (raknare[typ] || 0) + 1;
            const p = "[" + typ + "-" + raknare[typ] + "]";
            tillPlatshallare.set(k, p);
            tillVarde.set(p, varde);
        }
        return tillPlatshallare.get(k);
    };

    // Längsta namnet först, så att "Anna Svensson" byts ut före "Anna".
    const sorterade = [...new Set(namn.map((n) => n.trim()).filter(Boolean))]
        .sort((a, b) => b.length - a.length);
    const namnRe = sorterade.map((n) => ({
        namn: n,
        re: new RegExp("(^|[^" + BOKSTAV + "])(" + regexText(n).replace(/\s+/g, "\\s+") + ")(?![" + BOKSTAV + "])", "gi")
    }));

    function maskera(text) {
        if (typeof text !== "string" || text === "") return text;
        let t = text;
        // Adresser först: ett namn eller id inuti en adress följer då med adressen.
        for (const m of MONSTER) {
            t = t.replace(m.re, (traff) => platshallare(m.typ, traff));
        }
        for (const { namn: n, re } of namnRe) {
            t = t.replace(re, (_, fore, traff) => fore + platshallare("NAMN", traff, n.toLowerCase()));
        }
        return t;
    }

    function aterstall(text) {
        if (typeof text !== "string" || tillVarde.size === 0) return text;
        return text.replace(/\[(?:NAMN|LÄNK|ID|E-POST|PERSONNUMMER)-\d+\]/g, (p) => tillVarde.has(p) ? tillVarde.get(p) : p);
    }

    return { maskera, aterstall, antal: () => tillVarde.size };
}

/** Maskerar system-texten och alla meddelanden i ett anrop till Claude. */
export function maskeraAnrop(maskering, { system, messages }) {
    return {
        system: maskering.maskera(system),
        messages: messages.map((m) => ({
            ...m,
            content: typeof m.content === "string"
                ? maskering.maskera(m.content)
                : Array.isArray(m.content)
                    ? m.content.map((b) => (b && b.type === "text" ? { ...b, text: maskering.maskera(b.text) } : b))
                    : m.content
        }))
    };
}
