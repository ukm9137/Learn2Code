// Maskeringen som tar bort personuppgifter innan något skickas till Claude.
// Alla namn och adresser här är påhittade; id:n byggs ihop så att integritetskontrollen inte larmar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { skapaMaskering, maskeraAnrop, tolkaNamnlista } from '../PlaneraKunskap/maskera.js';

const guid = ['1a2b3c4d', '5e6f', '7a8b', '9c0d', '1e2f3a4b5c6d'].join('-');
const uppgift = 'https://portal.kunskapsskolan.se/course/step/3/tab/2/task/' + '98765';
const dokument = 'https://docs.google.com/document/d/e/' + ['2PACX', '-1vQ', 'y'.repeat(30)].join('') + '/pub';

test('namnlistan tolkas från inställningen', () => {
  assert.deepEqual(tolkaNamnlista('Testa\nTesta Påhittsson, Lärarnamn;  \n x'), ['Testa', 'Testa Påhittsson', 'Lärarnamn']);
  assert.deepEqual(tolkaNamnlista(''), []);
  assert.deepEqual(tolkaNamnlista(undefined), []);
});

test('namn byts ut, hela ord och oavsett skiftläge', () => {
  const m = skapaMaskering(['Testa', 'Testa Påhittsson']);
  const ut = m.maskera('Hej Testa Påhittsson! TESTA har läxa. Testamente och Testan ska inte bytas.');
  assert.equal(ut, 'Hej [NAMN-1]! [NAMN-2] har läxa. Testamente och Testan ska inte bytas.');
  assert.ok(!/påhittsson/i.test(ut));
  assert.equal(m.aterstall('Bra jobbat, [NAMN-2]!'), 'Bra jobbat, TESTA!');
});

test('länkar, id:n, e-post och personnummer byts ut och sätts tillbaka', () => {
  const m = skapaMaskering([]);
  const text = `Uppgift: ${uppgift}\nDokument: ${dokument}\nid="måndag-${guid}"\nMejla ` +
    ['larare', 'skola.se'].join('@') + '\nPnr 200101011234';
  const ut = m.maskera(text);
  assert.ok(!ut.includes('98765'), 'uppgifts-id');
  assert.ok(!ut.includes('2PACX'), 'dokument-id');
  assert.ok(!ut.includes(guid), 'GUID');
  assert.ok(!ut.includes('@'), 'e-post');
  assert.ok(!ut.includes('200101011234'), 'personnummer');
  assert.match(ut, /\[LÄNK-1\][\s\S]*\[LÄNK-2\][\s\S]*\[ID-1\][\s\S]*\[E-POST-1\][\s\S]*\[PERSONNUMMER-1\]/);
  assert.equal(m.aterstall(ut), text, 'allt kommer tillbaka');
});

test('samma värde får samma platshållare, okända lämnas orörda', () => {
  const m = skapaMaskering(['Testa']);
  assert.equal(m.maskera(`${uppgift} och ${uppgift}, Testa och testa`), '[LÄNK-1] och [LÄNK-1], [NAMN-1] och [NAMN-1]');
  assert.equal(m.aterstall('[LÄNK-9] [NAMN-1]'), '[LÄNK-9] Testa');
  assert.equal(m.antal(), 2);
});

test('ett namn i en adress följer med adressen', () => {
  const m = skapaMaskering(['testa']);
  const url = 'https://example.org/testa/sida';
  assert.equal(m.maskera(`Se ${url}`), 'Se [LÄNK-1]');
  assert.equal(m.aterstall('[LÄNK-1]'), url);
});

test('hela anropet maskeras, svaret i JSON återställs', () => {
  const m = skapaMaskering(['Testa Påhittsson']);
  const anrop = maskeraAnrop(m, {
    system: 'Eleven heter Testa Påhittsson.',
    messages: [
      { role: 'user', content: `Läxa: ${uppgift}` },
      { role: 'assistant', content: [{ type: 'text', text: 'Hej Testa Påhittsson' }] }
    ]
  });
  const allt = JSON.stringify(anrop);
  assert.ok(!allt.includes('Påhittsson') && !allt.includes('98765'));
  assert.equal(anrop.messages[0].role, 'user');
  const svar = JSON.stringify({ uppgifter: [{ titel: 'Läxa', lankar: [{ url: '[LÄNK-1]', titel: 'Uppgift' }] }] });
  assert.equal(JSON.parse(m.aterstall(svar)).uppgifter[0].lankar[0].url, uppgift);
});
