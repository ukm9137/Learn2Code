/*
 * Kunskapsporten-insamlaren
 * -------------------------
 * Körs i Kunskapsporten (som Snippet i DevTools eller som bokmärke).
 * Skriptet LÄSER bara. Det klickar enbart på knapparna för att byta vecka
 * och byter flik i loggboken. Inget skickas till någon server: resultatet lämnas
 * bara till planeraren i samma webbläsare, i urklippet eller i en fil som du
 * själv laddar ner.
 *
 * OBS: Chromes bokmärken får vara högst 10 000 tecken. bygg.sh stoppar om
 * bokmärket blir för långt, så håll texterna korta.
 */
(async () => {
  'use strict';
  const VERSION = 1; // dataformatets version
  const BOKMARKE = 'v12'; // bokmärkets version, visas i rutan
  const SAJT = 'https://ukm9137.github.io';
  const PLANERAREN = `${SAJT}/Learn2Code/PlaneraKunskap/`;
  const VECKOLAGET = `${SAJT}/Learn2Code/planeraren/`;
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
  ruta.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;background:#fff;color:#222;' +
    'border:2px solid #2a6f97;border-radius:9px;padding:12px;font:15px sans-serif;max-width:340px';
  const rubrik = document.createElement('strong');
  rubrik.textContent = `Insamlaren ${BOKMARKE}`;
  const rad = document.createElement('div');
  rad.style.margin = '6px 0';
  const knappar = document.createElement('div');
  const lugn = document.createElement('div');
  lugn.style.cssText = 'font-size:12px;color:#555';
  lugn.textContent = '🔒 Allt stannar i din webbläsare.';
  ruta.append(rubrik, rad, knappar, lugn);
  document.documentElement.appendChild(ruta);
  // Blazor kan skriva om hela sidan när loggboken byter flik och då ta bort rutan.
  // Sätt tillbaka den direkt om den försvinner, tills man trycker Stäng.
  const vakt = setInterval(() => {
    if (!ruta.isConnected) document.documentElement.appendChild(ruta);
  }, 250);
  const stang = () => { clearInterval(vakt); ruta.remove(); };

  const status = (msg) => { rad.textContent = msg; };
  const knapp = (etikett, gor) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = etikett;
    b.style.cssText = 'margin:0 6px 6px 0;padding:6px;font:inherit';
    b.addEventListener('click', gor);
    knappar.appendChild(b);
    return b;
  };

  if (typeof window.Blazor === 'undefined' || typeof window.Blazor.navigateTo !== 'function') {
    const PORTAL = 'https://portal.kunskapsskolan.se/';
    const iPortalen = location.origin + '/' === PORTAL;
    status(iPortalen ? 'Logga in och kör bokmärket igen.'
      : 'Kör bokmärket i Kunskapsporten.');
    if (!iPortalen) knapp('Öppna Kunskapsporten', () => { location.href = PORTAL; });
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
  const rensa = (el, bort = '') => {
    const k = el.cloneNode(true);
    // Kryssrutornas läge finns som egenskap, inte alltid som attribut.
    const original = el.querySelectorAll('input');
    k.querySelectorAll('input').forEach((inp, i) => {
      if (original[i] && original[i].checked) inp.setAttribute('checked', '');
    });
    k.querySelectorAll('script,style,svg,img,iframe,noscript,video,audio,canvas,.avatar-wrapper,.toggle-button' + bort)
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
      procent: text(pb),
      html: rensa(vp)
    });
  };

  /* Rutan visar vilket steg som pågår och tickar varje sekund */
  const start = Date.now();
  const sek = () => Math.round((Date.now() - start) / 1000);
  let pagar = '';
  const ticker = setInterval(() => {
    if (pagar) status(`Läser ${pagar} … rör inte sidan! ${sek()} s`);
  }, 1000);
  const avbrytKnapp = knapp('Avbryt', () => {
    avbryt = true;
    avbrytKnapp.disabled = true;
  });

  const steg = async (namn, gor) => {
    if (avbryt) { fel.push(`${namn}: avbrutet`); return; }
    if (Date.now() - start > T.total) { fel.push(`${namn}: tiden tog slut`); return; }
    pagar = namn;
    try { await gor(); } catch (e) { fel.push(`${namn}: ${e && e.message ? e.message : e}`); }
  };

  /* ---------- Själva insamlingen ---------- */
  const startsida = location.pathname;

  await steg('arbetsgången', async () => {
    if (!(await gaTill('/logbook/workpath'))) throw Error('ej öppnad');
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
    if (!(await gaTill('/logbook/goals'))) throw Error('ej öppnad');
    lasHuvud('/logbook/goals');
  });

  await steg('bedömningarna', async () => {
    if (!(await gaTill('/logbook/assessments'))) throw Error('ej öppnad');
    lasHuvud('/logbook/assessments');
  });

  /* Länkar till elevens steg och teman (menyn Mina kurser och Steg). Kursinnehållet
     finns där och inte i loggboken. Planeraren läser sidorna efteråt. */
  const kurser = {};
  await steg('kurserna', async () => {
    for (const t of ['Mina kurser', 'Steg']) {
      const e = [...document.body.querySelectorAll('*')]
        .find((x) => !x.children.length && text(x) === t && !x.closest('a[href^="/"]'));
      if (e) { e.click(); await vantaTyst(); }
    }
    // Länkarna kan vara relativa (course/…), så läs den färdiga adressen a.href
    document.querySelectorAll('a[href]').forEach((a) => {
      const u = new URL(a.href);
      if (u.origin === location.origin && /^\/course\/(step|theme)\/\d+/i.test(u.pathname) && !/task/i.test(u.pathname)) kurser[u.href] = text(a);
    });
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
    kurser: Object.entries(kurser),
    fel
  });

  const storlek = `${Math.round(data.length / 1024)} kB`;

  /* Skicka direkt till en planerare: öppna den i en ny flik och lämna över datan
     med postMessage när den säger att den är redo. Bara den fliken på planerarens
     adress kan ta emot datan. */
  const oppnade = [];
  const skicka = (adress) => () => {
    const fonster = window.open(adress, '_blank');
    if (!fonster) return status('Fliken blockerades. Använd Ladda ner.');
    oppnade.push(fonster);
    status('Skickar …');
    let klart = false;
    const lyssna = (e) => {
      if (e.origin !== SAJT || e.source !== fonster) return;
      if (e.data === 'ks-planerare-redo') {
        fonster.postMessage(data, SAJT);
      } else if (e.data === 'ks-planerare-mottaget') {
        klart = true;
        window.removeEventListener('message', lyssna);
        status('Klart! Planeraren har tagit emot allt.');
      }
    };
    window.addEventListener('message', lyssna);
    setTimeout(() => {
      if (!klart) status('Planeraren svarade inte. Använd Ladda ner.');
    }, 30000);
  };

  /* Planeraren kan be om text från uppgiftssidor i portalen (📥 Hämta material).
     Bara från flikar bokmärket själv öppnat, bara portalens egna sidor, högst 5 åt gången. */
  const hamtaSida = async (u) => {
    const s = new URL(u);
    if (s.origin !== location.origin) return;
    window.Blazor.navigateTo(s.pathname + s.search);
    // Ett tema kan skicka vidare till sin första flik, så adressen behöver bara börja likadant
    await vantaPa(() => location.pathname.toLowerCase().startsWith(s.pathname.toLowerCase()));
    await vantaTyst();
    const omr = () => $('main') || document.body;
    if (text(omr()).length < 200) await vantaTyst();
    // Bort: anteckningar, sidopanelen, profilen med elevens namn, menyn och verktygsraden
    return { url: u, html: rensa(omr(), ',dialog,textarea,[contenteditable],.sidebar,.portal-column-4,.pageHeaderProfileLink,.CourseToolbar') };
  };
  let ko = Promise.resolve();
  window.addEventListener('message', (e) => {
    const d = e.data;
    if (e.origin !== SAJT || !oppnade.includes(e.source) || !d || d.typ !== 'ks-hamta') return;
    e.source.postMessage({ typ: 'ks-hamtar' }, SAJT);
    ko = ko.then(async () => {
      const sidor = [];
      for (const u of [].concat(d.lankar).slice(0, 5)) {
        status(`Hämtar material ${sidor.length + 1} …`);
        try { const s = await hamtaSida(u); if (s) sidor.push(s); } catch { /* hoppa över */ }
      }
      e.source.postMessage({ typ: 'ks-material', sidor }, SAJT);
      status('Klart! Materialet är skickat.');
    });
  });

  const kopiera = async () => {
    try {
      await navigator.clipboard.writeText(data);
      status('Kopierat! Tryck Ctrl+V i planeraren.');
    } catch {
      status('Kopiering nekades. Använd Ladda ner.');
    }
  };

  const laddaNer = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
    a.download = `kunskapsporten-${new Date().toISOString().slice(0, 10)}.json`;
    ruta.appendChild(a);
    a.click();
    a.remove();
    status('Släpp filen i planeraren.');
  };

  status(`Klart på ${sek()} s! ${sidor.length} delar, ${storlek}${fel.length ? `, ${fel.length} problem` : ''}.`);
  if (fel.length) console.warn('[Insamlare]', fel);
  knapp('Provplaneraren', skicka(PLANERAREN));
  knapp('Veckoläget', skicka(VECKOLAGET));
  knapp('Kopiera', kopiera);
  knapp('Ladda ner', laddaNer);
  knapp('Stäng', stang);
})();
