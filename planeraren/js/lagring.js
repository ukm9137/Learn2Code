// Sparar data lokalt i webbläsaren. Inget skickas någonstans.
const NYCKEL = 'kunskapsporten-planeraren:modell';

export function sparaModell(modell) {
  try {
    localStorage.setItem(NYCKEL, JSON.stringify(modell));
    return true;
  } catch {
    return false; // t.ex. privat läge eller full lagring
  }
}

export function hamtaModell() {
  try {
    const s = localStorage.getItem(NYCKEL);
    return s ? JSON.parse(s) : null;
  } catch {
    return null;
  }
}

export function raderaModell() {
  try { localStorage.removeItem(NYCKEL); } catch { /* inget att göra */ }
}
