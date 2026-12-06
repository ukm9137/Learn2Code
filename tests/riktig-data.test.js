// Tester mot riktig exempel-HTML från portalen i data/ (gitignorerad, committas aldrig).
// Saknas filerna hoppas testerna över. Kontrollerna är strukturella så att inga
// riktiga uppgifter om eleven hamnar i den här filen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { las, finns, parseHtml } from './hjalp.js';
import { tolka } from '../planeraren/js/tolkning/index.js';

const filer = { workpath: 'data/workpath.html', goals: 'data/goals.html', assessments: 'data/assessments.html' };
const saknas = (f) => (finns(f) ? false : `${f} saknas`);

test('riktig arbetsgång', { skip: saknas(filer.workpath) }, () => {
  const m = tolka(las(filer.workpath), { parseHtml });
  assert.equal(m.veckor.length, 1);
  const v = m.veckor[0];
  assert.ok(v.ar && v.vecka, 'vecka och år hittas');
  assert.ok(v.kurser.length > 0, 'minst en kurs');
  assert.ok(v.kurser.every((k) => k.kurs), 'varje kurs har namn');
  assert.ok(v.kurser.flatMap((k) => k.uppgifter).every((u) => u.titel && u.id), 'uppgifter har titel och id');
  assert.ok(v.kommunikationspass.length > 0, 'minst ett kommunikationspass');
  assert.ok(v.kommunikationspass.every((p) => p.amne && !/och SvA|språkval/.test(p.amne)), 'ämnen normaliserade');
  assert.equal(m.veckoplanering.length, 1);
  assert.ok(m.veckoplanering[0].amnen.every((a) => a.totalt >= a.klara), 'klara ≤ totalt');
});

test('riktiga mål', { skip: saknas(filer.goals) }, () => {
  const m = tolka(las(filer.goals), { parseHtml });
  assert.ok(m.mal.length > 5);
  assert.ok(m.mal.every((x) => x.amne && /^[A-F]$/.test(x.slutmal)), 'slutmål är A–F');
  assert.ok(m.mal.some((x) => x.typ === 'steg') && m.mal.some((x) => x.typ === 'kurs'));
});

test('riktiga bedömningar', { skip: saknas(filer.assessments) }, () => {
  const m = tolka(las(filer.assessments), { parseHtml });
  const b = m.bedomningar;
  assert.ok(b.length > 5);
  assert.ok(b.every((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.datum) && x.vecka && x.amne), 'datum, vecka och ämne');
  assert.ok(b.every((x, i) => i === 0 || b[i - 1].datum >= x.datum), 'nyaste först');
  assert.ok(b.some((x) => x.poang), 'några har poäng');
  assert.ok(b.every((x) => !x.poang || (x.poang.max > 0 && x.poang.fatt <= x.poang.max)), 'rimliga poäng');
  assert.ok(b.some((x) => x.relationTillMal), 'några jämförs med målet');
  assert.ok(b.some((x) => x.missadDeadline), 'missade deadlines hittas');
});
