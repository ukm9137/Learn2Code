/*
 * Kunskapsporten-insamlaren
 * -------------------------
 * Körs i Kunskapsporten (som Snippet i DevTools eller som bokmärke).
 * Skriptet LÄSER bara. Det klickar enbart på knapparna för att byta vecka
 * och byter flik i loggboken. Inget skickas till någon server: resultatet lämnas
 * bara till planeraren i samma webbläsare, i urklippet eller i en fil som du
 * själv laddar ner.
 */
(async () => {
  'use strict';
  const VERSION = 1; // dataformatets version
  const BOKMARKE = 'v5'; // bokmärkets version, visas i rutan
  const PLANERAREN = 'https://ukm9137.github.io/Learn2Code/PlaneraKunskap/';
  const PLANERAREN_URSPRUNG = new URL(PLANERAREN).origin;
  // tyst: hur länge sidan ska vara stilla innan den räknas som färdigritad
  // tystMax: längsta väntan på att sidan blir stilla (portalen kan ändra sig hela tiden)
  // max: längsta väntan på att en flik eller vecka byts
  // total: tidsgräns för hela insamlingen; steg som inte hunnit hoppas över
  const T = Object.assign({ tyst: 800, tystMax: 2500, max: 8000, poll: 100, total: 120000 }, window.ksTider || {});
  let avbryt = false;

  const vila = (ms) => new Promise((r) => setTimeout(r, ms));
  const text = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
  const $ = (sel) => document.querySelector(sel);

  /* ---------- Liten statusruta på sidan ---------- */
  const ruta = document.createElement('div');
  ruta.setAttribute('data-ks-insamlare', '');
  Object.assign(ruta.style, {
    position: 'fixed', right: '16px', bottom: '16px', zIndex: '2147483647',
    background: '#fff', color: '#222', border: '2px solid #2a6f97', borderRadius: '10px',
    padding: '14px 16px', font: '15px/1.4 system-ui, sans-serif', maxWidth: '340px',
    boxShadow: '0 4px 18px rgba(0,0,0,.25)'
  });
  const rubrik = document.createElement('strong');
  rubrik.textContent = `Kunskapsporten-insamlaren ${BOKMARKE}`;
  const rad = document.createElement('div');
  rad.style.margin = '6px 0 10px';
  const knappar = document.createElement('div');
  ruta.append(rubrik, rad, knappar);
  document.documentElement.appendChild(ruta);
  // Blazor kan skriva om hela sidan när loggboken byter flik och då ta bort rutan.
  // Sätt tillbaka den direkt om den försvinner, tills man trycker Stäng.
  const vakt = setInterval(() => {
    if (!ruta.isConnected) document.documentElement.appendChild(ruta);
  }, 250);
  const stang = () => { clearInterval(vakt); ruta.remove(); };

  const status = (msg) => { rad.textContent = msg; console.log('[Insamlare] ' + msg); };
  const knapp = (etikett, gor) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = etikett;
    Object.assign(b.style, {
      margin: '0 6px 6px 0', padding: '6px 10px', font: 'inherit', cursor: 'pointer',
      borderRadius: '6px', border: '1px solid #2a6f97', background: '#e8f1f7', color: '#123'
    });
    b.addEventListener('click', gor);
    knappar.appendChild(b);
    return b;
  };

  if (typeof window.Blazor === 'undefined' || typeof window.Blazor.navigateTo !== 'function') {
    status('Det här verkar inte vara Kunskapsporten. Öppna portalen (portal.kunskapsskolan.se) och kör skriptet där.');
    knapp('Stäng', stang);
    return;
  }

  /* ---------- Vänta på att sidan ritats klart ---------- */
  const vantaTyst = () => new Promise((klar) => {
    let t;
    const slut = () => { o.disconnect(); clearTimeout(t); clearTimeout(m); clearInterval(koll); klar(); };
    const o = new MutationObserver((andringar) => {
      if (andringar.every((a) => ruta.contains(a.target))) return;
      clearTimeout(t); t = setTimeout(slut, T.tyst);
    });
    o.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
    t = setTimeout(slut, T.tyst);
    const m = setTimeout(slut, T.tystMax);
    const koll = setInterval(() => { if (avbryt) slut(); }, 200);
  });

  const vantaPa = async (villkor, max = T.max) => {
    const slut = Date.now() + max;
    while (Date.now() < slut && !avbryt) {
      if (villkor()) return true;
      await vila(T.poll);
    }
    return false;
  };

  const gaTill = async (sokvag) => {
    if (location.pathname !== sokvag) window.Blazor.navigateTo(sokvag);
    const ok = await vantaPa(() => location.pathname === sokvag && $(`.tab-list a.selected[href="${sokvag}"]`));
    await vantaTyst();
    return ok;
  };

  /* Klicka på en veckoknapp (Föregående / Innevarande vecka / Nästa) inom ett område. */
  const bytVecka = async (omrade, titel) => {
    const b = $(`${omrade} button[title="${titel}"]`);
    if (!b) return false;
    const fore = text($(`${omrade} span`));
    b.click();
    await vantaPa(() => text($(`${omrade} span`)) !== fore, titel === 'Innevarande vecka' ? 1500 : T.max);
    await vantaTyst();
    return true;
  };

  /* ---------- Rensa HTML: ta bort skript, bilder och de flesta attribut ---------- */
  const TILLATNA = /^(class|id|href|role|type|value|checked|colspan|rowspan|title|aria-label|data-)/;
  const rensa = (el) => {
    const k = el.cloneNode(true);
    // Kryssrutornas läge finns som egenskap, inte alltid som attribut.
    const original = el.querySelectorAll('input');
    k.querySelectorAll('input').forEach((inp, i) => {
      if (original[i] && original[i].checked) inp.setAttribute('checked', '');
    });
    k.querySelectorAll('script,style,svg,img,iframe,noscript,video,audio,canvas,.avatar-wrapper,.toggle-button')
      .forEach((e) => e.remove());
    [k, ...k.querySelectorAll('*')].forEach((e) =>
      [...e.attributes].forEach((a) => { if (!TILLATNA.test(a.name)) e.removeAttribute(a.name); }));
    return k.outerHTML.replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ');
  };

  const sidor = [];
  const fel = [];

  const lasHuvud = (sida) => {
    const huvud = $('.portal-column-9') || $('main') || document.body;
    const etikett = text($('.calendar-selector span')) || sida;
    sidor.push({ sida, etikett, html: rensa(huvud) });
  };

  const lasVeckoplanering = () => {
    const vp = $('.week-planner-parent-wrapper');
    if (!vp) return;
    const pb = vp.querySelector('.progress-bar');
    sidor.push({
      sida: 'veckoplanering',
      etikett: text(vp.querySelector('.weekselector-small span')),
      procent: pb ? pb.textContent.replace(/\s+/g, ' ').trim() : '',
      procentHtml: pb ? pb.outerHTML.slice(0, 2000) : '',
      html: rensa(vp)
    });
  };

  /* Rutan visar vilket steg som pågår och tickar varje sekund */
  const start = Date.now();
  const sek = () => Math.round((Date.now() - start) / 1000);
  let pagar = '';
  const ticker = setInterval(() => {
    if (pagar) rad.textContent = `Läser ${pagar} … rör inte sidan och byt inte flik. (${sek()} s)`;
  }, 1000);
  const avbrytKnapp = knapp('Avbryt och använd det som hämtats', () => {
    avbryt = true;
    avbrytKnapp.disabled = true;
    status('Avbryter …');
  });

  const tider = [];
  const steg = async (namn, gor) => {
    if (avbryt) { fel.push(`${namn}: avbrutet`); return; }
    if (Date.now() - start > T.total) { fel.push(`${namn}: hoppades över, tidsgränsen nåddes`); return; }
    pagar = namn;
    status(`Läser ${namn} … rör inte sidan och byt inte flik. (${sek()} s)`);
    const borjan = Date.now();
    try { await gor(); } catch (e) { fel.push(`${namn}: ${e && e.message ? e.message : e}`); }
    tider.push({ steg: namn, ms: Date.now() - borjan });
    console.log(`[Insamlare] ${namn} tog ${Date.now() - borjan} ms`);
  };

  /* ---------- Själva insamlingen ---------- */
  const startsida = location.pathname;

  await steg('arbetsgången', async () => {
    if (!(await gaTill('/logbook/workpath'))) throw new Error('kunde inte öppna Arbetsgång');
    await bytVecka('.calendar-selector', 'Innevarande vecka');
    lasHuvud('/logbook/workpath');
    if (await bytVecka('.calendar-selector', 'Föregående')) {
      lasHuvud('/logbook/workpath');
      await bytVecka('.calendar-selector', 'Innevarande vecka');
    }
    if (await bytVecka('.calendar-selector', 'Nästa')) {
      lasHuvud('/logbook/workpath');
      await bytVecka('.calendar-selector', 'Innevarande vecka');
    }
  });

  await steg('veckoplaneringen', async () => {
    await bytVecka('.weekselector-small', 'Innevarande vecka');
    lasVeckoplanering();
    if (await bytVecka('.weekselector-small', 'Föregående')) {
      lasVeckoplanering();
      await bytVecka('.weekselector-small', 'Innevarande vecka');
    }
  });

  await steg('målen', async () => {
    if (!(await gaTill('/logbook/goals'))) throw new Error('kunde inte öppna Mål');
    lasHuvud('/logbook/goals');
  });

  await steg('bedömningarna', async () => {
    if (!(await gaTill('/logbook/assessments'))) throw new Error('kunde inte öppna Bedömningar');
    lasHuvud('/logbook/assessments');
  });

  if (startsida !== location.pathname && startsida.startsWith('/')) {
    try { window.Blazor.navigateTo(startsida); } catch { /* inget */ }
  }

  /* ---------- Lämna över resultatet ---------- */
  pagar = '';
  clearInterval(ticker);
  avbrytKnapp.remove();

  const data = JSON.stringify({
    typ: 'kunskapsporten-insamling',
    version: VERSION,
    hamtad: new Date().toISOString(),
    sidor,
    fel,
    tider
  });
  window.ksData = data;

  const storlek = `${Math.round(data.length / 1024)} kB`;

  /* Skicka direkt till planeraren: öppna den i en ny flik och lämna över datan
     med postMessage när planeraren säger att den är redo. Bara planerarens
     adress kan ta emot datan. */
  const skicka = () => {
    const fonster = window.open(PLANERAREN, '_blank');
    if (!fonster) {
      status('Planeraren kunde inte öppnas (popup-blockerare?). Använd "Kopiera" eller "Ladda ner fil".');
      return;
    }
    status('Öppnar planeraren …');
    let klart = false;
    const lyssna = (e) => {
      if (e.origin !== PLANERAREN_URSPRUNG) return;
      if (e.data === 'ks-planerare-redo') {
        fonster.postMessage(data, PLANERAREN_URSPRUNG);
      } else if (e.data === 'ks-planerare-mottaget') {
        klart = true;
        window.removeEventListener('message', lyssna);
        status('Klart! Planeraren har tagit emot loggboken. Du kan stänga den här rutan.');
      }
    };
    window.addEventListener('message', lyssna);
    setTimeout(() => {
      if (!klart) status('Planeraren svarade inte. Använd "Kopiera" eller "Ladda ner fil" i stället.');
    }, 30000);
  };

  const kopiera = async () => {
    let orsak = '';
    try {
      await navigator.clipboard.writeText(data);
      status(`Kopierat (${storlek})! Öppna planeraren och tryck Ctrl+V.`);
      return;
    } catch (e) {
      orsak = (e && (e.name || e.message)) || String(e);
      console.warn('[Insamlare] Urklipp nekades:', e);
    }
    // Reservmetod för webbläsare som inte tillåter navigator.clipboard
    const ta = document.createElement('textarea');
    ta.value = data;
    ruta.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
    if (ok) status(`Kopierat (${storlek})! Öppna planeraren och tryck Ctrl+V.`);
    else status(`Kunde inte kopiera (${orsak}). Använd "Skicka till planeraren" eller "Ladda ner fil".`);
  };

  const laddaNer = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
    a.download = `kunskapsporten-${new Date().toISOString().slice(0, 10)}.json`;
    ruta.appendChild(a);
    a.click();
    a.remove();
    status('Filen är nedladdad. Släpp den i planeraren.');
  };

  status(`Klart på ${sek()} s! ${sidor.length} delar lästa (${storlek})${fel.length ? `, ${fel.length} problem (se konsolen)` : ''}. Tryck "Skicka till planeraren".`);
  if (fel.length) console.warn('[Insamlare] Problem:', fel);
  console.log('[Insamlare] Klart. Skriv copy(ksData) om knapparna inte fungerar.');
  knapp('Skicka till planeraren', skicka);
  knapp('Kopiera', kopiera);
  knapp('Ladda ner fil', laddaNer);
  knapp('Stäng', stang);
  window.dispatchEvent(new CustomEvent('ks-insamling-klar'));
})();
