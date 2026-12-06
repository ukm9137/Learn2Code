// Kör insamlaren mot en låtsasportal i jsdom: Blazor-navigering, veckoknappar och
// fördröjd rendering efterliknas. Allt innehåll är påhittat (fixturerna).
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { las, parseHtml } from './hjalp.js';
import { tolka } from '../planeraren/js/tolkning/index.js';

const fixtur = {
  arbetsgang: las('tests/fixturer/arbetsgang.html'),
  mal: las('tests/fixturer/mal.html'),
  bedomningar: las('tests/fixturer/bedomningar.html')
};

function skapaPortal(start = '/logbook/calendar') {
  const dom = new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>', {
    url: `https://portal.kunskapsskolan.se${start}`,
    runScripts: 'outside-only',
    pretendToBeVisual: true
  });
  const w = dom.window;
  const d = w.document;
  const lage = { huvudvecka: 0, sidovecka: 0, klick: [] };

  const flikar = (aktiv) => ['/logbook/calendar', '/logbook/assessments', '/logbook/goals', '/logbook/workpath']
    .map((p) => `<li class="tab"><a href="${p}"${p === aktiv ? ' class="selected"' : ''}>${p}</a></li>`).join('');

  const sidopanel = () => `<div class="portal-column-3">
    <button aria-label="Testelev Hemlig" class="toggle-button"></button><div class="avatar-wrapper">bild</div>
    <div class="week-planner-parent-wrapper"><div class="week-planner-div"><div class="widgets">
      <div class="progress-bar"><svg><text>${80 + lage.sidovecka}%</text></svg></div>
      <div class="kui-btn-group weekselector-small"><span>Vecka ${10 + lage.sidovecka}</span>
        <button title="Föregående"></button><button title="Innevarande vecka"></button><button title="Nästa"></button></div></div>
      <div class="tab-panel"><div class="open-close"><h5>Matematik</h5><div class="goals-progress"><i class="progress-circle complete"></i></div></div></div>
    </div></div></div>`;

  const innehall = (p) => {
    if (p === '/logbook/workpath') {
      return fixtur.arbetsgang
        .replace('Vecka 10, 2027', `Vecka ${10 + lage.huvudvecka}, 2027`)
        .replace(/<div class="portal-column-3">[\s\S]*$/, '') + '</div>';
    }
    if (p === '/logbook/goals') return fixtur.mal;
    if (p === '/logbook/assessments') return fixtur.bedomningar;
    return '<div class="portal-column-9"><p>Schema</p></div>';
  };

  // Ritar om sidan lite senare, som Blazor gör efter ett serveranrop.
  const rita = () => setTimeout(() => {
    d.getElementById('app').innerHTML =
      `<ul class="tab-list">${flikar(w.location.pathname)}</ul><div class="portal-columns">${innehall(w.location.pathname)}${sidopanel()}</div>`;
  }, 30);

  w.Blazor = {
    navigateTo(p) { w.history.pushState({}, '', p); rita(); }
  };

  d.addEventListener('click', (e) => {
    const b = e.target.closest('button[title]');
    if (!b) return;
    const sida = b.closest('.weekselector-small') ? 'sidovecka' : b.closest('.calendar-selector') ? 'huvudvecka' : null;
    if (!sida) return;
    lage.klick.push(`${sida}:${b.title}`);
    lage[sida] = b.title === 'Föregående' ? lage[sida] - 1 : b.title === 'Nästa' ? lage[sida] + 1 : 0;
    rita();
  });

  rita();
  w.ksTider = { tyst: 60, max: 1500, poll: 10 };
  return { dom, w, d, lage };
}

const korInsamlare = async (w) => {
  const klar = new Promise((r) => w.addEventListener('ks-insamling-klar', r, { once: true }));
  await new Promise((r) => setTimeout(r, 50));
  w.eval(las('planeraren/skript/insamlare.js'));
  let t;
  const grans = new Promise((_, f) => { t = setTimeout(() => f(new Error('insamlaren blev inte klar')), 20000); });
  await Promise.race([klar, grans]).finally(() => clearTimeout(t));
  return JSON.parse(w.ksData);
};

test('insamlaren läser tre veckor, veckoplanering, mål och bedömningar', { timeout: 30000 }, async () => {
  const { w, d, lage } = skapaPortal();
  const data = await korInsamlare(w);

  assert.equal(data.typ, 'kunskapsporten-insamling');
  assert.deepEqual(data.fel, []);
  assert.deepEqual(data.sidor.map((s) => `${s.sida} ${s.etikett}`), [
    '/logbook/workpath Vecka 10, 2027',
    '/logbook/workpath Vecka 9, 2027',
    '/logbook/workpath Vecka 11, 2027',
    'veckoplanering Vecka 10',
    'veckoplanering Vecka 9',
    '/logbook/goals /logbook/goals',
    '/logbook/assessments /logbook/assessments'
  ]);
  assert.equal(data.sidor[3].procent, '80%');

  // Läser bara: veckorna ställs tillbaka och man hamnar där man började.
  assert.equal(lage.huvudvecka, 0);
  assert.equal(lage.sidovecka, 0);
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(w.location.pathname, '/logbook/calendar');

  // Inget namn, inga bilder eller skript följer med.
  const allt = JSON.stringify(data);
  assert.ok(!allt.includes('Testelev'), 'elevens namn får inte följa med');
  assert.ok(data.sidor.every((s) => !/<svg|<script|<img/.test(s.html)), 'rensad HTML');

  // Kryssade dagar bevaras genom rensningen.
  const m = tolka(JSON.stringify(data), { parseHtml });
  assert.deepEqual(m.veckor.map((v) => v.vecka), [9, 10, 11]);
  assert.deepEqual(m.veckor[1].kurser[0].uppgifter[0].dagar, ['måndag', 'onsdag']);
  assert.deepEqual(m.veckoplanering.map((v) => [v.vecka, v.procent]), [[9, 79], [10, 80]]);
  assert.equal(m.mal.length, 3);
  assert.equal(m.bedomningar.length, 6);

  // Statusrutan visar knapparna.
  const ruta = d.querySelector('[data-ks-insamlare]');
  assert.ok(ruta.textContent.includes('Klart!'));
  assert.ok([...ruta.querySelectorAll('button')].some((b) => b.textContent === 'Kopiera'));
  w.close();
});

test('insamlaren säger till om den körs utanför portalen', { timeout: 10000 }, async () => {
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://example.org/', runScripts: 'outside-only' });
  dom.window.eval(las('planeraren/skript/insamlare.js'));
  await new Promise((r) => setTimeout(r, 50));
  const ruta = dom.window.document.querySelector('[data-ks-insamlare]');
  assert.ok(ruta.textContent.includes('inte vara Kunskapsporten'));
  assert.equal(dom.window.ksData, undefined);
  dom.window.close();
});
