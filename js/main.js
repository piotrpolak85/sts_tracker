import {
  SAMPLE_TLE,
  utworzSatrec,
  obliczPozycjeZSatrec,
  obliczWidoczZObserwatora,
  obliczSladOrbity,
  obliczFootprint,
  obliczTerminator,
  obliczPrzeloty
} from './propagator.js';
import { pobierzTLE, pobierzGeoJson, pobierzZrodloTle } from './api.js';
import { rysujMape } from './views/mapView.js';
import { rysujRadar } from './views/radarView.js';
import { rysujGlobe } from './views/globeView.js';

const ODŚWIEŻENIE_SLADU_MS = 15000;
const ODŚWIEŻENIE_TERMINATORA_MS = 60000;
const ODŚWIEŻENIE_PRZELOTOW_MS = 60000;

const canvas = document.getElementById('orbit-canvas');
const ctx = canvas.getContext('2d');
const wyborSatelity = document.getElementById('sat-select');
const etykietaSatName = document.getElementById('sat-name');
const etykietaStatusu = document.getElementById('dane-status');
const przyciskMapa = document.getElementById('btn-mode-map');
const przyciskRadar = document.getElementById('btn-mode-radar');
const przyciskGlobe = document.getElementById('btn-mode-globe');
const globeCanvas = document.getElementById('globe-canvas');
const poleLat = document.getElementById('obs-lat');
const poleLon = document.getElementById('obs-lon');
const etykietaTrybu = document.getElementById('tryb-status');
const wyborMnoznika = document.getElementById('time-scale');
const przyciskPauzy = document.getElementById('btn-time-pause');
const listaPrzelotow = document.getElementById('pass-list');

let kontynenty = null;
let satelity = [{
  nazwa: 'ISS (ZARYA)',
  line1: SAMPLE_TLE.iss[0],
  line2: SAMPLE_TLE.iss[1]
}];
let aktywnyIndeks = 0;
let aktywnySatrec = null;
let tryb = 'mapa';
let obserwator = { latitude: 54.27, longitude: 21.75, height: 0 }; // Węgorzewo
let sladOrbity = [];
let terminator = null;
let ostatnieObliczenieSladu = 0;
let ostatnieObliczenieTerminatora = 0;
let ostatnieObliczeniePrzelotow = 0;
let czasSymulacji = new Date();
let ostatniaSciana = Date.now();
let mnoznikCzasu = 1;
let czasWstrzymany = false;
let przeloty = [];

// Synchronizacja rozdzielczości Canvasa z rozmiarem kontenera rodzica
function resizeCanvas() {
  canvas.width = canvas.parentElement.clientWidth;
  canvas.height = canvas.parentElement.clientHeight;
  globeCanvas.width = canvas.parentElement.clientWidth;
  globeCanvas.height = canvas.parentElement.clientHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

function aktualizujTelemetrie(pozycja, teraz) {
  if (!pozycja) return;
  document.getElementById('sat-lat').textContent = `LAT: ${pozycja.latitude.toFixed(2)}°`;
  document.getElementById('sat-lon').textContent = `LON: ${pozycja.longitude.toFixed(2)}°`;
  document.getElementById('sat-alt').textContent = `ALT: ${pozycja.altitude.toFixed(1)} km`;
  document.getElementById('sat-vel').textContent = `VEL: ${pozycja.velocity.toFixed(2)} km/s`;
  document.getElementById('utc-clock').textContent = `UTC: ${teraz.toISOString().substr(11, 8)}`;
}

function ustawTryb(nowyTryb) {
  tryb = nowyTryb;
  przyciskMapa.classList.toggle('aktywny', tryb === 'mapa');
  przyciskRadar.classList.toggle('aktywny', tryb === 'radar');
  przyciskGlobe.classList.toggle('aktywny', tryb === 'globe');
  canvas.hidden = tryb === 'globe';
  globeCanvas.hidden = tryb !== 'globe';
}

przyciskMapa.addEventListener('click', () => ustawTryb('mapa'));
przyciskRadar.addEventListener('click', () => ustawTryb('radar'));
przyciskGlobe.addEventListener('click', () => ustawTryb('globe'));

function aktualizujObserwatora() {
  const lat = parseFloat(poleLat.value);
  const lon = parseFloat(poleLon.value);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;

  obserwator = {
    latitude: Math.max(-90, Math.min(90, lat)),
    longitude: Math.max(-180, Math.min(180, lon)),
    height: 0
  };
  const domyslneWegorzewo = Math.abs(obserwator.latitude - 54.27) < 0.005 && Math.abs(obserwator.longitude - 21.75) < 0.005;
  etykietaTrybu.textContent = domyslneWegorzewo
    ? 'OBS: Węgorzewo'
    : `OBS: ${obserwator.latitude.toFixed(2)}°N ${obserwator.longitude.toFixed(2)}°E`;
  ostatnieObliczeniePrzelotow = 0;
}

poleLat.addEventListener('input', aktualizujObserwatora);
poleLon.addEventListener('input', aktualizujObserwatora);

wyborMnoznika.addEventListener('change', () => {
  mnoznikCzasu = Number(wyborMnoznika.value) || 1;
});

przyciskPauzy.addEventListener('click', () => {
  czasWstrzymany = !czasWstrzymany;
  przyciskPauzy.textContent = czasWstrzymany ? 'WZNÓW' : 'PAUZA';
  przyciskPauzy.classList.toggle('aktywny', czasWstrzymany);
});

function ustawAktywnegoSatelite(indeks) {
  aktywnyIndeks = indeks;
  aktywnySatrec = utworzSatrec(satelity[aktywnyIndeks].line1, satelity[aktywnyIndeks].line2);
  sladOrbity = [];
  ostatnieObliczenieSladu = 0;
  ostatnieObliczeniePrzelotow = 0;
  etykietaSatName.textContent = `SAT: ${satelity[aktywnyIndeks].nazwa}`;
}

function wypelnijListeSatelitow() {
  wyborSatelity.innerHTML = '';
  satelity.forEach((satelita, indeks) => {
    const opcja = document.createElement('option');
    opcja.value = String(indeks);
    opcja.textContent = satelita.nazwa;
    wyborSatelity.appendChild(opcja);
  });

  const indeksIss = satelity.findIndex(s => s.nazwa.toUpperCase().includes('ISS'));
  ustawAktywnegoSatelite(indeksIss >= 0 ? indeksIss : 0);
  wyborSatelity.value = String(aktywnyIndeks);
}

wyborSatelity.addEventListener('change', () => {
  ustawAktywnegoSatelite(Number(wyborSatelity.value) || 0);
});

// Pobranie kontynentów i świeżych orbit; w razie błędu zostaje TLE zapasowe z propagator.js
async function inicjalizacjaDanych() {
  const [wynikTle, wynikGeo] = await Promise.allSettled([pobierzTLE(), pobierzGeoJson()]);

  if (wynikGeo.status === 'fulfilled') {
    kontynenty = wynikGeo.value;
  } else {
    console.error('Nie udało się wczytać kontynentów:', wynikGeo.reason);
  }

  if (wynikTle.status === 'fulfilled') {
    satelity = wynikTle.value;
    const zrodlo = pobierzZrodloTle();
    etykietaStatusu.textContent = zrodlo.includes('lokalne')
      ? 'DANE: TLE lokalne'
      : `DANE: ${zrodlo}`;
  } else {
    console.error('Nie udało się pobrać TLE z CelesTrak:', wynikTle.reason);
    etykietaStatusu.textContent = 'DANE: TLE zapasowe';
  }
  wypelnijListeSatelitow();
}

function formatujCzasUtc(data) {
  return data.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
}

function pokazPrzeloty() {
  if (!przeloty.length) {
    listaPrzelotow.textContent = 'Brak przelotu EL > 10° w kolejnych 24 h';
    return;
  }

  listaPrzelotow.innerHTML = przeloty.slice(0, 8).map(przelot => `
    <div class="pass-row">
      <span>AOS ${formatujCzasUtc(przelot.aos)}</span>
      <span>TCA ${formatujCzasUtc(przelot.tca)} · EL ${przelot.maxElevation.toFixed(1)}° · AZ ${przelot.azimuthTca.toFixed(0)}°</span>
      <span>LOS ${formatujCzasUtc(przelot.los)}</span>
    </div>
  `).join('');
}

function petla() {
  const terazSciana = Date.now();
  const uplyneloMs = terazSciana - ostatniaSciana;
  ostatniaSciana = terazSciana;
  if (!czasWstrzymany) {
    czasSymulacji = new Date(czasSymulacji.getTime() + uplyneloMs * mnoznikCzasu);
  }
  const teraz = czasSymulacji;
  const pozycja = aktywnySatrec ? obliczPozycjeZSatrec(aktywnySatrec, teraz) : null;

  if (aktywnySatrec && teraz.getTime() - ostatnieObliczenieSladu >= ODŚWIEŻENIE_SLADU_MS) {
    sladOrbity = obliczSladOrbity(aktywnySatrec, teraz);
    ostatnieObliczenieSladu = teraz.getTime();
  }
  if (aktywnySatrec && teraz.getTime() - ostatnieObliczeniePrzelotow >= ODŚWIEŻENIE_PRZELOTOW_MS) {
    przeloty = obliczPrzeloty(aktywnySatrec, teraz, obserwator, 24, 1);
    pokazPrzeloty();
    ostatnieObliczeniePrzelotow = teraz.getTime();
  }

  if (tryb === 'radar') {
    const widok = aktywnySatrec ? obliczWidoczZObserwatora(aktywnySatrec, teraz, obserwator) : null;
    rysujRadar(ctx, {
      obserwator,
      satelity: widok ? [{ nazwa: satelity[aktywnyIndeks].nazwa, ...widok }] : [],
      szerokosc: canvas.width,
      wysokosc: canvas.height
    });
  } else if (tryb === 'globe') {
    const widok = aktywnySatrec ? obliczWidoczZObserwatora(aktywnySatrec, teraz, obserwator) : null;
    rysujGlobe(globeCanvas, {
      geoJson: kontynenty,
      slad: sladOrbity,
      footprint: obliczFootprint(pozycja),
      satelity: pozycja ? [{ pozycja, widok }] : [],
      obserwator,
      szerokosc: globeCanvas.width,
      wysokosc: globeCanvas.height
    });
  } else {
    // Ślad ±90 min i terminator przeliczane są okresowo, nie w każdej klatce
    if (teraz.getTime() - ostatnieObliczenieTerminatora >= ODŚWIEŻENIE_TERMINATORA_MS) {
      terminator = obliczTerminator(teraz);
      ostatnieObliczenieTerminatora = teraz.getTime();
    }

    rysujMape(ctx, {
      geoJson: kontynenty,
      terminator,
      slad: sladOrbity,
      footprint: obliczFootprint(pozycja),
      satelity: pozycja ? [{ pozycja, etykieta: satelity[aktywnyIndeks].nazwa }] : [],
      szerokosc: canvas.width,
      wysokosc: canvas.height
    });
  }

  aktualizujTelemetrie(pozycja, teraz);
  requestAnimationFrame(petla);
}

aktualizujObserwatora();
inicjalizacjaDanych();
petla();
