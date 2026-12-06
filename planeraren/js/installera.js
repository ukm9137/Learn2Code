// Instruktionssidan: hämtar insamlarens kod och gör kopieringsknappar och bokmärke av den.
const $ = (id) => document.getElementById(id);

async function kopiera(text, statusId) {
  try {
    await navigator.clipboard.writeText(text);
    $(statusId).textContent = 'Kopierat!';
    $(statusId).className = 'ok';
  } catch {
    $(statusId).textContent = 'Kunde inte kopiera automatiskt. Markera och kopiera själv.';
    $(statusId).className = 'fel';
  }
}

const hamta = (fil) => fetch(fil, { cache: 'no-cache' }).then((r) => {
  if (!r.ok) throw new Error(`${fil}: ${r.status}`);
  return r.text();
});

try {
  const kod = await hamta('skript/insamlare.js');
  const bokmarke = 'javascript:' + encodeURIComponent(kod);
  $('kopieraSkript').addEventListener('click', () => kopiera(kod, 'skriptStatus'));
  $('kopieraBokmarke').addEventListener('click', () => kopiera(bokmarke, 'bokmarkeStatus'));
  $('bokmarke').href = bokmarke;
  $('bokmarke').addEventListener('click', (e) => {
    e.preventDefault();
    $('bokmarkeStatus').textContent = 'Dra länken till bokmärkesfältet i stället för att klicka.';
  });
} catch (e) {
  $('skriptStatus').textContent = `Kunde inte ladda skriptet (${e.message}).`;
  $('skriptStatus').className = 'fel';
}

try {
  const rader = (await hamta('skript/test-bokmarken.txt')).split('\n').filter((r) => r.startsWith('javascript:'));
  const lista = $('testbokmarken');
  rader.forEach((rad, i) => {
    const li = document.createElement('li');
    const kod = document.createElement('code');
    kod.textContent = rad;
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = `Kopiera test ${i + 1}`;
    const s = document.createElement('span');
    s.id = `test${i}`;
    b.addEventListener('click', () => kopiera(rad, s.id));
    li.append(b, ' ', s, document.createElement('br'), kod);
    lista.append(li);
  });
} catch { /* testlistan är frivillig */ }
