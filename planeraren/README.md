# Veckoläget

(Tidigare *Kunskapsporten-planeraren*. Adressen är fortfarande `/planeraren/`.)

Hjälper en elev (och förälder) att få överblick över loggboken i Kunskapsporten och planera veckan.

## Så hänger det ihop

1. **Insamlaren** (`skript/insamlare.js`) körs i Kunskapsporten som Snippet eller bokmärke.
   Portalen är byggd med Blazor Server, så skriptet kan inte hämta sidor med `fetch`.
   I stället bläddrar det med `Blazor.navigateTo` och veckoknapparna och läser den färdiga sidan:
   Arbetsgång (förra, denna och nästa vecka), Veckoplanering, Mål och Bedömningar.
   HTML:en rensas (inga skript, bilder, namn) och lämnas över via urklipp eller fil.
2. **Veckoläget** (`index.html`) tolkar det inklistrade och sparar resultatet i `localStorage`.
   Tolkningen ligger här och inte i insamlaren, så att rättningar bara kräver en ny version på GitHub Pages.
3. **Installationen** görs nu med bokmärket i `../PlaneraKunskap/bokmarke.html`, som fungerar med båda planerarna
   (knappen *Veckoläget* skickar hit med postMessage). `installera.html` skickar vidare dit.
   Andra sätt (Snippet, testbokmärken) står i `../PlaneraKunskap/sa-fungerar-det.html`.
4. **Elevguiden** (`sa-gor-du.html`) förklarar i enkla steg hur planeraren används varje vecka.

## Filer

| Fil | Innehåll |
|---|---|
| `js/tolkning/arbetsgang.js` | Arbetsgång och sidopanelen Veckoplanering |
| `js/tolkning/mal.js` | Mål per ämne (HT, VT, slutmål, strategi) |
| `js/tolkning/bedomningar.js` | Återkoppling: poäng, relation till målet, missade deadlines |
| `js/modell.js` | Den gemensamma datamodellen (beskriven överst i filen) |
| `js/text.js` | Ämnesnamn, veckonummer och texthjälp |
| `skript/konsoltest.js`, `skript/test-bokmarken.txt` | Små tester för att se vad som är tillåtet på datorn |

## Tester

```
npm install
npm test
```

`tests/fixturer/` är påhittade. Riktig exempel-HTML läggs i `data/` (gitignorerad) som
`workpath.html`, `goals.html` och `assessments.html`; testerna i `tests/riktig-data.test.js`
hoppas över om filerna saknas.

## Integritet

Inga inloggningsuppgifter lagras och ingen elevdata skickas till någon server.
Inget från portalen committas. Det kontrolleras automatiskt:

- `data/` står i `.gitignore`.
- `verktyg/integritetskontroll.js` letar efter Google-dokument-id, riktiga uppgifts-id
  från portalen (fyra eller fler siffror efter `/task/`), GUID:er, e-postadresser, filer under `data/` och
  **egna förbjudna ord** som elevens namn.
- De egna orden står i `data/forbjudna-ord.txt` (en per rad), som själv aldrig committas.
  Skapa filen i varje ny codespace:

  ```
  mkdir -p data && printf 'Förnamn\nFörnamn Efternamn\n' > data/forbjudna-ord.txt
  ```

- `npm install` slår på en pre-commit-spärr (`.githooks/pre-commit`) som stoppar en commit
  med fynd. Kontrollen ingår också i `npm test`, och kan köras separat med `npm run integritet`.
