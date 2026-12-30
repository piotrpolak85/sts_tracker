// Pobieranie i parsowanie świeżych danych orbitalnych TLE (CelesTrak) oraz pliku GeoJSON.

const URL_CELESTRAK = 'https://celestrak.org/NORAD/elements/gp.php?GROUP=stations&FORMAT=tle';
const URL_CELESTRAK_PLAIN = 'https://celestrak.org/NORAD/elements/stations.txt';
const URL_TLE_LOKALNE = 'data/iss-tle.txt';
const URL_KONTYNETY = 'data/land-110m.geojson';
let zrodloTle = '';

/**
 * Dzieli odpowiedź TLE na rekordy: nazwa + dwie linie elementów.
 * @param {string} tekst Surowy tekst w formacie TLE
 * @returns {Array<{nazwa: string, line1: string, line2: string}>}
 */
export function parsujTLE(tekst) {
  const linie = tekst.replace(/\r\n?/g, '\n').split('\n').map(l => l.trim()).filter(Boolean);
  const wynik = [];

  for (let i = 0; i + 2 < linie.length; i += 3) {
    const [nazwa, line1, line2] = linie.slice(i, i + 3);
    if (line1.startsWith('1 ') && line2.startsWith('2 ')) {
      wynik.push({ nazwa, line1, line2 });
    }
  }
  return wynik;
}

/**
 * Pobiera aktualne TLE stacji orbitalnych z API CelesTrak.
 * @param {string} url Adres endpointu TLE
 * @returns {Promise<Array<{nazwa: string, line1: string, line2: string}>>}
 */
export async function pobierzTLE(url = URL_CELESTRAK) {
  const zrodla = url === URL_CELESTRAK
    ? [
        { url: URL_CELESTRAK, nazwa: 'CelesTrak GP (live)' },
        { url: URL_CELESTRAK_PLAIN, nazwa: 'CelesTrak stations (live)' },
        { url: URL_TLE_LOKALNE, nazwa: 'TLE lokalne' }
      ]
    : [{ url, nazwa: 'TLE niestandardowe' }];

  const bledy = [];
  for (const zrodlo of zrodla) {
    const kontroler = new AbortController();
    const limitCzasu = setTimeout(() => kontroler.abort(), 8000);
    try {
      const odpowiedz = await fetch(zrodlo.url, { signal: kontroler.signal, cache: 'no-store' });
      if (!odpowiedz.ok) throw new Error(`HTTP ${odpowiedz.status}`);
      const tekst = await odpowiedz.text();
      const satelity = parsujTLE(tekst);
      if (!satelity.length) throw new Error('Brak poprawnych rekordów TLE');
      zrodloTle = zrodlo.nazwa;
      return satelity;
    } catch (blad) {
      bledy.push(`${zrodlo.nazwa}: ${blad.message}`);
    } finally {
      clearTimeout(limitCzasu);
    }
  }
  zrodloTle = '';
  throw new Error(bledy.join('; '));
}

export function pobierzZrodloTle() {
  return zrodloTle;
}

/**
 * Pobiera lokalny, lekki plik GeoJSON z obrysem lądów.
 * @param {string} url Ścieżka do pliku GeoJSON
 * @returns {Promise<object>}
 */
export async function pobierzGeoJson(url = URL_KONTYNETY) {
  const odpowiedz = await fetch(url);
  if (!odpowiedz.ok) throw new Error(`HTTP ${odpowiedz.status}`);
  const geoJson = await odpowiedz.json();
  if (geoJson.type !== 'FeatureCollection') throw new Error('Nieprawidłowy format GeoJSON');
  return geoJson;
}
