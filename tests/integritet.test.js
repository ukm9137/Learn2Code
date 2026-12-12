// Integritetskontrollen: att den hittar det den ska, och att repot är rent.
// Exemplen byggs ihop med join() så att inga "riktiga" mönster står i den här filen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { granska, granskaRepo, tillatenAvsandare } from '../verktyg/integritetskontroll.js';

const regler = (fynd) => fynd.map((f) => f.regel);

test('allmänna mönster hittas', () => {
  const googleId = ['2PACX', '-1vQ', 'x'.repeat(30)].join('');
  assert.deepEqual(regler(granska('a.html', `<a href="https://docs.google.com/document/d/e/${googleId}/pub">`)), ['Google-dokument-id']);
  assert.deepEqual(regler(granska('a.html', 'https://portal.kunskapsskolan.se/course/step/3/tab/1/task/' + '12345')), ['uppgifts-id från portalen']);
  const guid = ['1a2b3c4d', '5e6f', '7a8b', '9c0d', '1e2f3a4b5c6d'].join('-');
  assert.deepEqual(regler(granska('a.js', `id="måndag-${guid}"`)), ['GUID (t.ex. uppgifts-id från arbetsgången)']);
  assert.deepEqual(regler(granska('a.md', 'kontakt: ' + ['anna', 'skola.se'].join('@'))), ['e-postadress']);
});

test('tillåtna exempel stoppas inte', () => {
  assert.deepEqual(granska('a.html', 'https://portal.kunskapsskolan.se/course/step/1/tab/2/task/3'), []);
  assert.deepEqual(granska('a.txt', 'Co-Authored-By: Claude <noreply@' + 'anthropic.com>'), []);
  assert.deepEqual(granska('a.html', 'id="måndag-aaaa-1111"'), []);
});

test('egna förbjudna ord hittas utan att visas i fynden', () => {
  const ord = ['Testelev Hemligsson'];
  const fynd = granska('anteckning.md', 'rad ett\nHej TESTELEV hemligsson!', ord);
  assert.equal(fynd.length, 1);
  assert.equal(fynd[0].rad, 2);
  assert.ok(!JSON.stringify(fynd).toLowerCase().includes('hemligsson'), 'ordet själv ska inte skrivas ut');
});

test('filer i data/ stoppas alltid', () => {
  assert.deepEqual(regler(granska('data/goals.html', '')), ['filer i data/ får aldrig committas']);
});

let iGit = true;
try { execFileSync('git', ['rev-parse', '--is-inside-work-tree'], { stdio: 'ignore' }); } catch { iGit = false; }

test('repot innehåller inga personuppgifter', { skip: iGit ? false : 'inte ett git-repo' }, () => {
  const { fynd } = granskaRepo();
  assert.deepEqual(fynd.map((f) => `${f.filnamn}:${f.rad} ${f.regel}`), []);
});

test('bara anonyma avsändaradresser tillåts i commits', () => {
  assert.ok(tillatenAvsandare(['12345+elev', 'users.noreply.github.com'].join('@')));
  assert.ok(tillatenAvsandare('noreply@anthropic.com'));
  assert.ok(tillatenAvsandare(['noreply', 'github.com'].join('@')));
  assert.ok(!tillatenAvsandare(['elev', 'skolan.se'].join('@')));
  assert.ok(!tillatenAvsandare(''));
});
