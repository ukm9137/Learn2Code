// Konsoltest för Kunskapsporten. Kör i konsolen (Ctrl+Shift+J / Cmd+Option+J).
// Läser bara. Går mellan Arbetsgång, Mål och Bedömningar och rapporterar vad som finns.
// Skriv sedan copy(ksDiag) för att kopiera resultatet.
(async () => {
  const vanta = () => new Promise((r) => {
    let t;
    const o = new MutationObserver(() => { clearTimeout(t); t = setTimeout(() => { o.disconnect(); r(); }, 1200); });
    o.observe(document.body, { childList: true, subtree: true, characterData: true });
    t = setTimeout(() => { o.disconnect(); r(); }, 1200);
  });
  const las = () => ({
    sida: location.pathname,
    tabeller: document.querySelectorAll('table').length,
    skuggrotter: [...new Set([...document.querySelectorAll('*')].filter((e) => e.shadowRoot).map((e) => e.tagName.toLowerCase()))],
    text: (document.querySelector('main') || document.body).innerText.replace(/\s+/g, ' ').trim().slice(0, 300)
  });
  window.ksDiag = { blazor: typeof Blazor, sidor: [] };
  for (const p of ['/logbook/workpath', '/logbook/goals', '/logbook/assessments']) {
    Blazor.navigateTo(p);
    await new Promise((r) => setTimeout(r, 300));
    await vanta();
    ksDiag.sidor.push(las());
  }
  console.log(ksDiag);
  console.log('Klart! Skriv nu: copy(ksDiag)');
})();
