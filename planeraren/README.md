# Kunskapsporten-planeraren

Hjälper en elev (och förälder) att få överblick över loggboken i Kunskapsporten och planera veckan.

## Så hänger det ihop

1. **Insamlaren** (`skript/insamlare.js`) körs i Kunskapsporten som Snippet eller bokmärke.
   Portalen är byggd med Blazor Server, så skriptet kan inte hämta sidor med `fetch`.
   I stället bläddrar det med `Blazor.navigateTo` och veckoknapparna och läser den färdiga sidan:
   Arbetsgång (förra, denna och nästa vecka), Veckoplanering, Mål och Bedömningar.
   HTML:en rensas (inga skript, bilder, namn) och lämnas över via urklipp eller fil.
2. **Planeraren** (`index.html`) tolkar det inklistrade och sparar resultatet i `localStorage`.
   Tolkningen ligger här och inte i insamlaren, så att rättningar bara kräver en ny version på GitHub Pages.
3. **Instruktionen** (`installera.html`) visar hur man installerar insamlaren på en Chromebook.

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
Inget från portalen committas.
