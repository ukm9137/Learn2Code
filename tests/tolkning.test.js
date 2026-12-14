// Tester mot påhittade fixturer (committas).
import test from 'node:test';
import assert from 'node:assert/strict';
import { las, parseHtml } from './hjalp.js';
import { tolka } from '../planeraren/js/tolkning/index.js';
import { tolkaArbetsgang, tolkaVeckoplanering } from '../planeraren/js/tolkning/arbetsgang.js';
import { tolkaMal } from '../planeraren/js/tolkning/mal.js';
import { tolkaBedomningar, hittaPoang, relationTillMal, insats, nastaSteg } from '../planeraren/js/tolkning/bedomningar.js';
import { normaliseraAmne, tolkaVecka, isoVecka } from '../planeraren/js/text.js';

const nu = new Date('2027-03-10T12:00:00');
const doc = (f) => parseHtml(las(`tests/fixturer/${f}.html`));

test('ämnesnamn normaliseras mellan sidorna', () => {
  assert.equal(normaliseraAmne('Svenska och SvA'), 'Svenska');
  assert.equal(normaliseraAmne('Franska, språkval'), 'Franska');
  assert.equal(normaliseraAmne('  Idrott och hälsa '), 'Idrott och hälsa');
});

test('veckor tolkas, även utan år', () => {
  assert.deepEqual(tolkaVecka('Vecka 49, 2026'), { ar: 2026, vecka: 49 });
  assert.deepEqual(tolkaVecka('Vecka 1', new Date('2026-12-30')), { ar: 2027, vecka: 1 });
  assert.deepEqual(tolkaVecka('Vecka 52', new Date('2027-01-03')), { ar: 2026, vecka: 52 });
  assert.deepEqual(isoVecka(new Date('2026-12-06T12:00:00')), { ar: 2026, vecka: 49 });
  assert.equal(tolkaVecka('ingen vecka här'), null);
});

test('arbetsgången: kurser med uppgifter, dagar och ämne', () => {
  const ag = tolkaArbetsgang(doc('arbetsgang'), nu);
  assert.equal(ag.ar, 2027);
  assert.equal(ag.vecka, 10);
  assert.equal(ag.kurser.length, 2);

  const [kretslopp, tidsresan] = ag.kurser;
  assert.equal(kretslopp.kurs, 'Kretslopp');
  assert.deepEqual(kretslopp.detaljer, { 'När': 'Tisdag', Plats: 'Sal 3' });
  assert.equal(kretslopp.uppgifter.length, 2);
  assert.deepEqual(kretslopp.uppgifter[0], {
    id: 'aaaa-1111', titel: 'Biologi v. 10: Fotosyntes', amne: 'Biologi', typ: 'practice', dagar: ['måndag', 'onsdag']
  });
  assert.equal(kretslopp.uppgifter[1].typ, 'exam');
  assert.deepEqual(kretslopp.uppgifter[1].dagar, []);
  assert.deepEqual(tidsresan.uppgifter, []);
});

test('arbetsgången: kommunikationspass med säkra länkar', () => {
  const ag = tolkaArbetsgang(doc('arbetsgang'), nu);
  assert.equal(ag.kommunikationspass.length, 3);
  const [ma, sp, sv] = ag.kommunikationspass;
  assert.equal(ma.amne, 'Matematik');
  assert.equal(ma.nar, 'Onsdag');
  assert.deepEqual(ma.lankar, [{ text: 'Steg 5 – bråk', url: 'https://portal.kunskapsskolan.se/course/step/1/tab/2/task/3', iPortalen: true }]);
  assert.equal(sp.amne, 'Spanska');
  assert.equal(sp.amneIPortalen, 'Spanska, språkval');
  assert.deepEqual(sp.lankar.map((l) => l.text), ['Glosor'], 'javascript:-länkar ska filtreras bort');
  assert.equal(sv.amne, 'Svenska');
});

test('veckoplaneringen: procent och mål per ämne', () => {
  const vp = tolkaVeckoplanering(doc('arbetsgang'), nu);
  assert.equal(vp.vecka, 10);
  assert.equal(vp.ar, 2027);
  assert.equal(vp.procent, 75);
  assert.deepEqual(vp.amnen.map(({ amne, klara, totalt }) => ({ amne, klara, totalt })), [
    { amne: 'Matematik', klara: 2, totalt: 4 },
    { amne: 'Kretslopp', klara: 1, totalt: 1 }
  ]);
});

test('mål: nivåer, flagga och strategi', () => {
  const mal = tolkaMal(doc('mal'));
  assert.equal(mal.length, 3);
  assert.deepEqual(mal[0], {
    amne: 'Matematik', amneIPortalen: 'Matematik', typ: 'steg', ht: 'C', vt: 'B', slutmal: 'B',
    flagga: 'gul', strategi: 'Räkna tio minuter varje dag.'
  });
  assert.equal(mal[1].amne, 'Spanska');
  assert.equal(mal[1].flagga, null);
  assert.equal(mal[2].typ, 'kurs');
  assert.equal(mal[2].strategi, null);
});

test('poäng hittas i olika skrivsätt', () => {
  assert.deepEqual(hittaPoang('Din poäng: 15\nMax: 40'), { fatt: 15, max: 40, delar: [] });
  assert.deepEqual(hittaPoang('Din poäng / Max.poäng: 28 / 31'), { fatt: 28, max: 31, delar: [] });
  assert.deepEqual(hittaPoang('Exit ticket:\n18 /18\nBra jobbat!'), { fatt: 18, max: 18, delar: [] });
  assert.deepEqual(hittaPoang('Resultat: 10/25 poäng.'), { fatt: 10, max: 25, delar: [] });
  assert.equal(hittaPoang('Rekommenderat termins/slutmål: B/A'), null);
  assert.equal(hittaPoang('Under v. 49-51 fortsätter kursen'), null);
});

test('relation till målet läses ur lärarens text', () => {
  assert.equal(relationTillMal('Ditt resultat ligger inte i fas med ditt terminsmål.'), 'under');
  assert.equal(relationTillMal('Du visar dock kunskaper under i ditt terminsmål.'), 'under');
  assert.equal(relationTillMal('För att nå ditt terminsmål behöver du bearbeta.'), 'under');
  assert.equal(relationTillMal('I nivå över terminsmål på provet.'), 'over');
  assert.equal(relationTillMal('Detta är i linje med ditt mål.'), 'i-linje');
  assert.equal(relationTillMal('Bra jobbat!'), null);
  // "inte" långt före "i fas med" i samma mening
  assert.equal(relationTillMal('Bra jobbat! Du har dock inte visat på kunskaper i fas med ditt terminsmål.'), 'under');
  assert.equal(relationTillMal('Du har ännu inte nått en nivå i linje med ditt mål.'), 'under');
  assert.equal(relationTillMal('Du visar inte kunskaper över ditt terminsmål.'), null);
  // "inte" i en annan mening påverkar inte
  assert.equal(relationTillMal('Glöm inte läxan. Detta är i linje med ditt mål.'), 'i-linje');
  // en mening under och en i linje: under vinner
  assert.equal(relationTillMal('Delprov 1 är i linje med ditt mål.\nDelprov 2 ligger under ditt terminsmål.'), 'under');
});

test('bedömningar: datum, vecka, poäng, steg och signal', () => {
  const b = tolkaBedomningar(doc('bedomningar'));
  assert.equal(b.length, 6);

  assert.equal(b[0].datum, '2027-03-10');
  assert.equal(b[0].vecka, 10);
  assert.equal(b[0].amne, 'Matematik');
  assert.equal(b[0].rubrik, 'Steg 5 - Bråk');
  assert.equal(b[0].steg, 5);
  assert.deepEqual(b[0].poang, { fatt: 20, max: 24, delar: [], godkantGrans: 12 });
  assert.equal(b[0].signal, 1);

  assert.equal(b[1].amne, 'Spanska');
  assert.equal(b[1].poang.fatt, 15);
  assert.equal(b[1].poang.max, 22);
  assert.equal(b[1].poang.delar.length, 2);
  assert.equal(b[1].relationTillMal, 'under');
  assert.equal(b[1].signal, -1);

  assert.deepEqual(b[2].nivaer, [{ namn: 'Cellens delar', niva: 'A' }, { namn: 'Fotosyntes', niva: 'B' }]);
  assert.equal(b[2].relationTillMal, 'over');

  assert.equal(b[3].missadDeadline, true);
  assert.equal(b[3].signal, -1);

  assert.equal(b[4].signal, -1, 'under godkäntgränsen');
  assert.equal(b[5].relationTillMal, 'i-linje');
  assert.equal(b[5].signal, 1);
});

test('tolka(): insamlarens JSON blir en hel modell', () => {
  const sidor = [
    { sida: '/logbook/workpath', etikett: 'Vecka 10, 2027', html: las('tests/fixturer/arbetsgang.html') },
    { sida: '/logbook/workpath', etikett: 'Vecka 9, 2027', html: las('tests/fixturer/arbetsgang.html').replace('Vecka 10, 2027', 'Vecka 9, 2027') },
    { sida: 'veckoplanering', etikett: 'Vecka 10', procent: '80%', html: las('tests/fixturer/arbetsgang.html') },
    { sida: '/logbook/goals', etikett: 'mål', html: las('tests/fixturer/mal.html') },
    { sida: '/logbook/assessments', etikett: 'bed', html: las('tests/fixturer/bedomningar.html') },
    { sida: '/logbook/okand', etikett: 'okänd', html: '<p>hej</p>' }
  ];
  const m = tolka(JSON.stringify({ typ: 'kunskapsporten-insamling', version: 1, hamtad: nu.toISOString(), sidor, fel: ['test'] }), { parseHtml, nu });

  assert.deepEqual(m.veckor.map((v) => v.vecka), [9, 10], 'veckorna sorteras');
  assert.equal(m.veckoplanering.length, 1, 'samma vecka slås ihop');
  assert.equal(m.veckoplanering[0].procent, 80, 'insamlarens procent används');
  assert.equal(m.mal.length, 3);
  assert.equal(m.bedomningar.length, 6);
  assert.ok(m.varningar.some((v) => v.includes('okänd')));
  assert.ok(m.varningar.some((v) => v.includes('Insamlaren: test')));

  const typ = Object.fromEntries(m.amnen.map((a) => [a.amne, a.typ]));
  assert.equal(typ.Matematik, 'steg');
  assert.equal(typ.Spanska, 'steg');
  assert.equal(typ.Kretslopp, 'kurs');
  assert.equal(m.amnen.find((a) => a.amne === 'Matematik').mal.slutmal, 'B');
});

test('tolka(): ren HTML och felaktig text', () => {
  const m = tolka(las('tests/fixturer/mal.html'), { parseHtml, nu });
  assert.equal(m.mal.length, 3);
  assert.throws(() => tolka('bara lite text', { parseHtml, nu }), /Kände inte igen/);
  assert.throws(() => tolka('   ', { parseHtml, nu }), /inget att läsa in/);
});

test('insats: beröm är skilt från nivån mot målet', () => {
  const t = 'Bra jobbat! Du har dock inte visat kunskaper i fas med ditt terminsmål.';
  assert.equal(insats(t.split('\n')), 'bra');
  assert.equal(relationTillMal(t), 'under');
  assert.equal(insats(['+ Tydlig struktur.', '- Fler exempel.']), 'bra');
  assert.equal(insats(['Detta gör du bra:', '- Du svarar på alla frågor.']), 'bra');
  assert.equal(insats(['Du har inte lämnat in uppgiften.']), null);
});

test('nästa steg: rubriker, listor, plus/minus och enskilda meningar', () => {
  assert.deepEqual(nastaSteg('Prov om vulkaner\n\nDetta gör du bra:\n- Du använder begreppen.\n\nDetta kan du utveckla:\n- Förklara orsaker.\n- Ge exempel.\n\nTerminsbetyg: C'),
    ['Förklara orsaker.', 'Ge exempel.']);
  assert.deepEqual(nastaSteg('Novell\n+ Bra miljöbeskrivning.\n- Läs igenom texten en gång till.\nDetta är i linje med ditt mål.'),
    ['Läs igenom texten en gång till.']);
  assert.deepEqual(nastaSteg('Bra jobbat! Du har dock inte visat kunskaper i fas med ditt terminsmål.\n\nFör att nå högre nivå kan du utveckla dina svar mer.'),
    ['För att nå högre nivå kan du utveckla dina svar mer.']);
  assert.deepEqual(nastaSteg('Bra kämpat! Glöm inte att repetera glosorna. Lycka till!'), ['Glöm inte att repetera glosorna.']);
  assert.deepEqual(nastaSteg('Tips inför nästa kurs!\nPlanera tiden bättre.\n\nHa ett fint lov!'), ['Planera tiden bättre.']);
  assert.deepEqual(nastaSteg('Inför provet ska du öva på dessa sidor\n\n10-12 bråk\n14-15 procent\n\nLycka till!'),
    ['Inför provet ska du öva på dessa sidor', '10-12 bråk', '14-15 procent']);
  assert.deepEqual(nastaSteg('Hörförståelse: 14/14'), []);
});

test('bedömningen får insats, målnivå och nästa steg', () => {
  const html = '<ul class="latest-assessments"><li><span class="assessment-date">2027-03-12</span><h5><strong>Historia</strong></h5>' +
    '<p>Vikingatiden: <br> Bra jobbat! Du har dock inte visat på kunskaper i fas med ditt terminsmål. <br><br>' +
    ' För att nå högre nivå kan du tänka på att utveckla dina svar. <br></p></li></ul>';
  const [b] = tolkaBedomningar(parseHtml(html));
  assert.equal(b.insats, 'bra');
  assert.equal(b.relationTillMal, 'under');
  assert.equal(b.signal, -1);
  assert.deepEqual(b.nastaSteg, ['För att nå högre nivå kan du tänka på att utveckla dina svar.']);
});
