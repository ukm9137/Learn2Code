# 📚 Provplanerare

Samlar veckans läxor och prov på ett ställe, gör quiz på materialet och har en plugghjälp som förklarar, sammanfattar och förhör dig.

Allt körs i webbläsaren. Dina uppgifter sparas bara i den webbläsare du använder.

## Så använder du den

0. **Snabbast: bokmärket "Hämta loggbok".** Öppna [bokmarke.html](bokmarke.html) och dra knappen till bokmärkesfältet. Klicka på bokmärket när du är inloggad i Kunskapsporten. Det läser arbetsgången (förra, denna och nästa vecka), veckoplaneringen, målen och bedömningarna. Tryck **Provplaneraren**, så öppnas planeraren (eller **Veckoläget** för översikten över veckan, målen och återkopplingen) och tar emot loggboken direkt. Det går också att trycka **Ladda ner fil** och släppa filen på planeraren, eller **Kopiera** och trycka **Ctrl+V**. Tryck sedan **🔎 Plocka ut läxor och prov**, så läggs de in som kort. Bara arbetsgång och veckoplanering skickas till Claude.
1. **Lägg till en läxa eller ett prov.** Öppna uppgiften i Kunskapsportalen och tryck **Ctrl+A** och sedan **Ctrl+C**. Gå till fliken **➕ Lägg till** och klistra in i rutan med **Ctrl+V**. Planeraren fyller i titel, text och länkar och försöker hitta datumet. Kontrollera uppgifterna, välj ämne och tryck **Spara**.
2. **Länkar till andra sidor.** Planeraren kan inte hämta andra webbsidor själv. Öppna länken, kopiera texten och klistra in den under länken. Då kommer den med i quiz och plugghjälp.
3. **Veckan.** Här ser du allt som ska vara klart de närmaste 7 dagarna. Ett prov får automatiskt en studieplan. Bocka av det du gjort och logga hur länge du pluggat.
4. **📚 Kursmaterial.** Innehållet i läxor och prov står i stegen och temana, inte i loggboken. När planeraren tagit emot loggboken läser den dina steg och teman via portalfliken och uppgifterna i *Lärandemål och uppgifter* som gäller denna eller nästa vecka (t.ex. "v. 50: Att kunna till provet"). **🔎 Plocka ut läxor och prov** använder texten.
5. **🧠 Quiz.** Claude gör flervalsfrågor på materialet. Klarar du minst 80 % bockas "Klarat quiz" av. Finns det bara en rubrik blir det inget quiz. Tryck då **📥 Hämta material** på kortet, så läses uppgiftens sidor i portalen (det fungerar i planeraren som bokmärket öppnade). Du kan också klistra in texten själv med **✏️ Ändra**.
6. **💬 Plugghjälp.** Välj en uppgift och be om en sammanfattning, en enklare förklaring, flashcards eller ett förhör. **✅ Är jag redo?** tittar på din checklista, plugglogg och dina quizresultat och föreslår vad du ska göra härnäst.
7. **📋 Kopiera veckans underlag** sätter ihop allt material till en text du kan klistra in i ett dokument. **💾 Exportera** och **📂 Importera** flyttar datan till en annan dator.

## Inställningar: API-nyckel

Quiz, plugghjälp och **Plocka ut läxor och prov** använder Claude från Anthropic och kräver en egen API-nyckel:

1. Skapa ett konto på [console.anthropic.com](https://console.anthropic.com/settings/keys), lägg in lite pengar och **sätt en låg utgiftsgräns**.
2. Skapa en API-nyckel och klistra in den under **⚙️ Inställningar**.
3. Tryck **Testa anslutningen**. Om det står att Claude inte går att nå kan skolans nätverk blockera `api.anthropic.com`.

Nyckeln sparas bara i din webbläsare och följer inte med när du exporterar.

**Vad lämnar webbläsaren?** Inget personligt. Loggboken, målen och bedömningarna sparas bara i webbläsaren. Det enda som skickas till Claude är text om läxor och prov, och bara när du använder quiz, plugghjälp eller **Plocka ut läxor och prov**. Före varje anrop byts namnen under **Inställningar → Skydda ditt namn**, alla länkar, id:n, e-postadresser och personnummer ut mot platshållare (`maskera.js`), och sätts tillbaka i svaret. Se [Så fungerar det](sa-fungerar-det.html#data). Använd planeraren bara på en dator som du själv använder. Den som kommer åt webbläsaren kommer också åt nyckeln.

Planeraren använder Claude Haiku 5.5, den billigaste modellen. Ett quiz kostar ungefär en fjärdedels cent och en fråga i plugghjälpen ännu mindre, så några dollar i krediter räcker mycket länge. Claude Pro-abonnemanget går inte att använda här: API:t har ett eget konto och egna krediter i Console.

## För den som vill ändra i koden

| Fil | Vad den gör |
|---|---|
| `index.html` | Sidans delar: flikar, formulär, chatt |
| `style.css` | Utseendet |
| `script.js` | Veckovyn, korten och formuläret |
| `data.js` | Sparar data, räknar datum och gör studieplanen |
| `klistra.js` | Tolkar inklistrad text: länkar, titel, datum |
| `quiz.js` | Gör och rättar quiz |
| `ai.js` | Plugghjälpen (chatten) och inställningarna |
| `claude.js` | Alla anrop till Claude |
| `maskera.js` | Tar bort namn, länkar och id:n innan något skickas till Claude |
| `kurser.js` | Läser elevens steg och teman i portalen och veckans uppgifter i dem |
| `material.js` | Hämtar text från uppgiftssidorna i portalen via bokmärkets flik |
| `portal.js` | Tar emot det bokmärket hämtat och plockar ut läxor och prov |
| `bokmarke.html` | Sidan där man installerar bokmärket |
| `sa-fungerar-det.html` | Hur allt hänger ihop, vad som lämnar webbläsaren, andra sätt att hämta och felsökning |
| `bokmarke/insamlare.js` | Bokmärkets kod, läsbar. Kör `bash bokmarke/bygg.sh` efter ändringar, så uppdateras `insamlare.min.js` som bokmärket byggs av |
| `vendor/anthropic.mjs` | Anthropics SDK paketerad till en fil (byggs om med `bash bygg-sdk.sh`) |

Provköra i codespace: kör `python3 -m http.server` i den här mappen och öppna port 8000. Sidan behöver öppnas via http och fungerar inte om man dubbelklickar på `index.html`.
