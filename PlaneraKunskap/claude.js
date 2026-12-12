// ===== claude.js =====
// Alla anrop till Claude (AI:n från Anthropic) görs här.
// Anropen går direkt från webbläsaren till Anthropic med elevens egen API-nyckel.
// Före varje anrop tas namn, länkar och id:n bort ur texten (maskera.js).

import Anthropic, {
    AuthenticationError,
    PermissionDeniedError,
    PaymentRequiredError,
    RateLimitError,
    BadRequestError,
    APIConnectionError,
    APIError
} from "./vendor/anthropic.mjs";
import { data } from "./data.js";
import { skapaMaskering, maskeraAnrop, tolkaNamnlista } from "./maskera.js";

// Claude Haiku 5.5 är den billigaste modellen (ungefär 0,10 / 0,50 dollar per miljon tokens in/ut)
// och räcker gott för sammanfattningar, quiz och att plocka ut läxor.
const MODELL = "claude-haiku-5-5";

export function harNyckel() {
    return data.installningar.apiNyckel.trim() !== "";
}

function klient() {
    if (!harNyckel()) {
        throw new Error("Ange en API-nyckel under ⚙️ Inställningar först.");
    }
    return new Anthropic({
        apiKey: data.installningar.apiNyckel.trim(),
        // Nyckeln ligger i elevens egen webbläsare. Det är okej här,
        // eftersom det är elevens egen nyckel och sidan inte delar den med någon.
        dangerouslyAllowBrowser: true
    });
}

// Skickar ett samtal till Claude och ger tillbaka svaret som text.
//   system   – instruktioner till Claude
//   messages – samtalet hittills: [{ role: "user" | "assistant", content: "..." }]
//   effort   – hur mycket Claude ska tänka: "low", "medium" eller "high"
//   format   – (valfritt) ett JSON-schema om svaret ska vara JSON
export async function fragaClaude({ system, messages, effort = "low", format }) {
    const outputConfig = { effort: effort };
    if (format) outputConfig.format = { type: "json_schema", schema: format };

    // Namn, länkar och id:n byts mot platshållare innan något lämnar webbläsaren
    // och sätts tillbaka i svaret (se maskera.js).
    const maskering = skapaMaskering(tolkaNamnlista(data.installningar.doljNamn));
    const maskerat = maskeraAnrop(maskering, { system: system, messages: messages });

    const svar = await klient().messages.create({
        model: MODELL,
        max_tokens: 16000,
        output_config: outputConfig,
        system: maskerat.system,
        messages: maskerat.messages
    });

    if (svar.stop_reason === "refusal") {
        throw new Error("Claude ville inte svara på det här. Försök att fråga på ett annat sätt.");
    }
    if (svar.stop_reason === "max_tokens") {
        throw new Error("Svaret blev för långt och klipptes av. Be om ett kortare svar.");
    }

    return maskering.aterstall(svar.content
        .filter(function (block) { return block.type === "text"; })
        .map(function (block) { return block.text; })
        .join(""));
}

// Kollar att nyckeln fungerar och att skolans nätverk släpper fram anropet.
// Hämtar bara information om modellen, så det kostar inget.
export async function testaAnslutning() {
    const modell = await klient().models.retrieve(MODELL);
    return modell.display_name || modell.id;
}

// Gör om ett fel till ett begripligt meddelande på svenska
export function felText(fel) {
    if (fel instanceof AuthenticationError) {
        return "API-nyckeln fungerar inte. Kontrollera att du kopierat hela nyckeln.";
    }
    if (fel instanceof PermissionDeniedError) {
        return "Nyckeln har inte behörighet att använda Claude.";
    }
    if (fel instanceof PaymentRequiredError) {
        return "Kontot saknar pengar eller har nått utgiftsgränsen. Kolla på console.anthropic.com.";
    }
    if (fel instanceof RateLimitError) {
        return "För många frågor på kort tid. Vänta en minut och försök igen.";
    }
    if (fel instanceof BadRequestError) {
        return "Claude kunde inte ta emot frågan (" + fel.message + ").";
    }
    if (fel instanceof APIConnectionError) {
        return "Kan inte nå Claude. Kolla internetanslutningen. Skolans nätverk kanske blockerar api.anthropic.com.";
    }
    if (fel instanceof APIError) {
        return "Något gick fel hos Anthropic (" + (fel.status || "okänt fel") + "). Försök igen om en stund.";
    }
    return fel.message || String(fel);
}
