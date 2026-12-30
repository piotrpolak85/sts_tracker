// Czysta matematyka orbitalna (SGP4/SDP4). Moduł nie odwołuje się do DOM ani kontekstu Canvasa.
import * as satellite from 'satellite.js';

export const PROMIEN_ZIEMI_KM = 6378.137;
const STOPNIE_NA_RADIAN = Math.PI / 180;
const RADIANY_NA_STOPNIE = 180 / Math.PI;

// Przykładowe TLE dla ISS (zapasowe, gdy CelesTrak jest niedostępny)
export const SAMPLE_TLE = {
  iss: [
    "1 25544U 98067A   26360.50000000  .00016717  00000-0  10270-3 0  9005",
    "2 25544  51.6416 247.4627 0006703 130.5360 325.0288 15.72125391563537"
  ]
};

/**
 * Normalizuje długość geograficzną do przedziału [-180°, 180°].
 * @param {number} stopnie
 * @returns {number}
 */
function normalizujDlugosc(stopnie) {
  return ((stopnie + 540) % 360) - 180;
}

/**
 * Tworzy rekord satrec z dwóch linii TLE (do wielokrotnego użycia bez ponownego parsowania).
 * @param {string} tleLine1
 * @param {string} tleLine2
 * @returns {object}
 */
export function utworzSatrec(tleLine1, tleLine2) {
  return satellite.twoline2satrec(tleLine1, tleLine2);
}

/**
 * Oblicza pozycję geodezyjną i prędkość satelity na zadany moment z gotowego rekordu satrec.
 * @param {object} satrec
 * @param {Date} data
 * @returns {{latitude: number, longitude: number, altitude: number, velocity: number}|null}
 */
export function obliczPozycjeZSatrec(satrec, data = new Date()) {
  const positionAndVelocity = satellite.propagate(satrec, data);
  if (!positionAndVelocity.position) return null;

  const gmst = satellite.gstime(data);
  const positionGd = satellite.eciToGeodetic(positionAndVelocity.position, gmst);

  // Konwersja radianów na stopnie
  const longitude = satellite.degreesLong(positionGd.longitude);
  const latitude = satellite.degreesLat(positionGd.latitude);
  const altitude = positionGd.height; // w km

  // Obliczenie prędkości całkowitej (wektor w km/s)
  const v = positionAndVelocity.velocity;
  const velocity = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);

  return { latitude, longitude, altitude, velocity };
}

export function getSatellitePosition(tleLine1, tleLine2, date = new Date()) {
  return obliczPozycjeZSatrec(utworzSatrec(tleLine1, tleLine2), date);
}

/**
 * Oblicza kąty patrzenia satelity z zadanego punktu na Ziemi (Radar Lokalny).
 * Wykorzystuje udokumentowany łańcuch: propagate -> gstime -> eciToEcf -> ecfToLookAngles.
 * @param {object} satrec Rekord z utworzSatrec()
 * @param {Date} data Chwila obserwacji
 * @param {{latitude: number, longitude: number, height?: number}} obserwator Współrzędne w stopniach, wysokość w km
 * @returns {{latitude: number, longitude: number, altitude: number, azimuth: number, elevation: number, rangeSat: number, widoczny: boolean}|null}
 */
export function obliczWidoczZObserwatora(satrec, data = new Date(), obserwator) {
  const positionAndVelocity = satellite.propagate(satrec, data);
  if (!positionAndVelocity.position) return null;

  const gmst = satellite.gstime(data);
  const positionGd = satellite.eciToGeodetic(positionAndVelocity.position, gmst);
  const positionEcf = satellite.eciToEcf(positionAndVelocity.position, gmst);
  const observerGd = {
    latitude: obserwator.latitude * STOPNIE_NA_RADIAN,
    longitude: obserwator.longitude * STOPNIE_NA_RADIAN,
    height: obserwator.height || 0
  };

  const look = satellite.ecfToLookAngles(observerGd, positionEcf);
  // atan2 w ecfToLookAngles zwraca azymut w (-π, π]; sprowadzamy do [0°, 360°)
  const azimuth = (((look.azimuth * RADIANY_NA_STOPNIE) % 360) + 360) % 360;
  const elevation = satellite.degreesLat(look.elevation);

  return {
    latitude: satellite.degreesLat(positionGd.latitude),
    longitude: satellite.degreesLong(positionGd.longitude),
    altitude: positionGd.height,
    azimuth,
    elevation,
    rangeSat: look.rangeSat,
    widoczny: elevation > 0
  };
}

/**
 * Wyznacza dwa punkty na krawędzi mapy (±180°) dla odcinka przecinającego południk 180°.
 * @param {{latitude: number, longitude: number, czas: Date, przyszlosc: boolean}} p1
 * @param {{latitude: number, longitude: number, czas: Date, przyszlosc: boolean}} p2
 * @returns {[object, object]} Punkt wyjścia na jednej krawędzi i wejścia na drugiej
 */
function punktyNaKrawedzi(p1, p2) {
  const roznica = p2.longitude - p1.longitude;
  const idzieNaWschod = ((roznica + 540) % 360) - 180 > 0;
  const dlugoscWyjcia = idzieNaWschod ? 180 : -180;
  const dlugoscWejscia = idzieNaWschod ? -180 : 180;
  const dlugoscP2Rozwinieta = idzieNaWschod ? p2.longitude + 360 : p2.longitude - 360;
  const t = (dlugoscWyjcia - p1.longitude) / (dlugoscP2Rozwinieta - p1.longitude);
  const latKrawedzi = p1.latitude + t * (p2.latitude - p1.latitude);

  return [
    { latitude: latKrawedzi, longitude: dlugoscWyjcia, czas: p1.czas, przyszlosc: p1.przyszlosc },
    { latitude: latKrawedzi, longitude: dlugoscWejscia, czas: p2.czas, przyszlosc: p2.przyszlosc }
  ];
}

/**
 * Oblicza ślad orbity (ground track) na +/- 90 minut co 1 minutę.
 * Zwraca tablicę segmentów: przy przeskoku długości geograficznej przez południk 180°
 * trasa jest dzielona, a na krawędziach mapy dodawane są punkty przecięcia,
 * dzięki czemu linia nie przecina całego ekranu.
 * @param {object} satrec Rekord z utworzSatrec()
 * @param {Date} dataSrodkowa Chwila aktualna symulacji
 * @param {{minutyPrzed?: number, minutyPo?: number, krokMinut?: number}} opcje
 * @returns {Array<Array<{latitude: number, longitude: number, czas: Date, przyszlosc: boolean}>>}
 */
export function obliczSladOrbity(satrec, dataSrodkowa = new Date(), opcje = {}) {
  const { minutyPrzed = 90, minutyPo = 90, krokMinut = 1 } = opcje;
  const segmenty = [];
  let aktualny = [];
  let poprzedni = null;

  for (let minuta = -minutyPrzed; minuta <= minutyPo; minuta += krokMinut) {
    const czas = new Date(dataSrodkowa.getTime() + minuta * 60000);
    const pozycja = obliczPozycjeZSatrec(satrec, czas);

    if (!pozycja) {
      if (aktualny.length) segmenty.push(aktualny);
      aktualny = [];
      poprzedni = null;
      continue;
    }

    const punkt = {
      latitude: pozycja.latitude,
      longitude: pozycja.longitude,
      czas,
      przyszlosc: minuta > 0
    };

    if (poprzedni && Math.abs(punkt.longitude - poprzedni.longitude) > 180) {
      const [wyjscie, wejscie] = punktyNaKrawedzi(poprzedni, punkt);
      aktualny.push(wyjscie);
      segmenty.push(aktualny);
      aktualny = [wejscie];
    }

    aktualny.push(punkt);
    poprzedni = punkt;
  }

  if (aktualny.length) segmenty.push(aktualny);
  return segmenty;
}

/**
 * Wyznacza obwód okręgu na kuli ziemskiej wokół podanego środka.
 * @param {{latitude: number, longitude: number}} srodek Środek w stopniach
 * @param {number} promienKatowy Promień kątowy w radianach
 * @param {number} liczbaPunktow Liczba punktów obwodu
 * @returns {{srodek: object, promienKatowy: number, obwod: number[][]}} Obwód jako [lon, lat] w stopniach
 */
function obliczOkregNaKuli(srodek, promienKatowy, liczbaPunktow = 120) {
  const lat0 = srodek.latitude * STOPNIE_NA_RADIAN;
  const lon0 = srodek.longitude * STOPNIE_NA_RADIAN;
  const sinPsi = Math.sin(promienKatowy);
  const cosPsi = Math.cos(promienKatowy);
  const obwod = [];

  for (let i = 0; i <= liczbaPunktow; i++) {
    const theta = (i / liczbaPunktow) * 2 * Math.PI;
    const lat = Math.asin(
      Math.sin(lat0) * cosPsi + Math.cos(lat0) * sinPsi * Math.cos(theta)
    );
    const lon = lon0 + Math.atan2(
      Math.sin(theta) * sinPsi * Math.cos(lat0),
      cosPsi - Math.sin(lat0) * Math.sin(lat)
    );
    // atan2 + lon0 może wyjść poza [-π, π], więc normalizeujemy do [-180°, 180°]
    obwod.push([normalizujDlugosc(lon * RADIANY_NA_STOPNIE), satellite.degreesLat(lat)]);
  }

  return { srodek, promienKatowy, obwod };
}

/**
 * Oblicza okrąg zasięgu widoczności satelity (footprint) dla elewacji > 0°.
 * Na kuli o promieniu R warunek e = 0 daje kąt środkowy ψ = arccos(R / (R + h)).
 * @param {{latitude: number, longitude: number, altitude: number}} pozycja Pozycja w stopniach i km
 * @param {number} liczbaPunktow Liczba punktów obwodu (domyślnie 120)
 * @returns {{srodek: object, promienKatowy: number, obwod: number[][]}|null}
 */
export function obliczFootprint(pozycja, liczbaPunktow = 120) {
  if (!pozycja || pozycja.altitude <= 0) return null;
  const promienKatowy = Math.acos(PROMIEN_ZIEMI_KM / (PROMIEN_ZIEMI_KM + pozycja.altitude));
  return obliczOkregNaKuli(
    { latitude: pozycja.latitude, longitude: pozycja.longitude },
    promienKatowy,
    liczbaPunktow
  );
}

/**
 * Oblicza pozycję Słońca i granicę nocy (terminator) dla zadanego czasu UTC.
 * Niskoprecyzyjna efemeryda słoneczna (błąd rzędu 0,01° szerokości, ~1° długości).
 * Dla każdej szerokości zwraca przedział długości nocy wokół punktu antysłonecznego:
 * sin(e) = sin(φ)·sin(δ) + cos(φ)·cos(δ)·cos(Δλ) < 0  =>  |Δλ − 180°| < arccos(tan(φ)·tan(δ)).
 * Reprezentacja pasmowa unika osobliwości długości na biegunach (promień 90°).
 * @param {Date} data Chwila UTC
 * @param {number} krokStopni Rozdzielczość wzdłuż szerokości geograficznej (domyślnie 1°)
 * @returns {{latSlonca: number, lonSlonca: number, lonNocy: number, pasma: number[][]}}
 *          pasma: [szerokość, lewaDlugosc, prawaDlugosc] w stopniach (lewa/prawa mogą wyjść poza [-180, 180])
 */
export function obliczTerminator(data = new Date(), krokStopni = 1) {
  const jd = data.getTime() / 86400000 + 2440587.5;
  const n = jd - 2451545.0; // dni od J2000.0

  const L = (((280.460 + 0.9856474 * n) % 360) + 360) % 360;
  const g = (((357.528 + 0.9856003 * n) % 360) + 360) % 360;
  const lambda = L + 1.915 * Math.sin(g * STOPNIE_NA_RADIAN) + 0.020 * Math.sin(2 * g * STOPNIE_NA_RADIAN);
  const epsilon = (23.439 - 0.0000004 * n) * STOPNIE_NA_RADIAN;
  const lambdaRad = lambda * STOPNIE_NA_RADIAN;

  const alpha = Math.atan2(Math.cos(epsilon) * Math.sin(lambdaRad), Math.cos(lambdaRad)) * RADIANY_NA_STOPNIE;
  const latSlonca = Math.asin(Math.sin(epsilon) * Math.sin(lambdaRad)) * RADIANY_NA_STOPNIE;
  const gmstStopnie = satellite.gstime(data) * RADIANY_NA_STOPNIE;
  const lonSlonca = normalizujDlugosc(alpha - gmstStopnie);
  const lonNocy = normalizujDlugosc(lonSlonca + 180);

  const tanSlonca = Math.tan(latSlonca * STOPNIE_NA_RADIAN);
  const pasma = [];

  for (let lat = -90; lat <= 90; lat += krokStopni) {
    const iloczyn = Math.tan(lat * STOPNIE_NA_RADIAN) * tanSlonca;
    // iloczyn >= 1: dzień polarny (brak nocy); <= -1: noc polarna (cała szerokość w cieniu)
    const polowa = iloczyn >= 1 ? 0 : iloczyn <= -1 ? 180 : Math.acos(iloczyn) * RADIANY_NA_STOPNIE;
    pasma.push([lat, lonNocy - polowa, lonNocy + polowa]);
  }

  return { latSlonca, lonSlonca, lonNocy, pasma };
}

/**
 * Wyznacza przeloty aktywnego satelity nad obserwatorem w zadanym horyzoncie.
 * Dla przekroczenia progu 10° wyznacza AOS, TCA i LOS oraz maksymalną elewację.
 * @param {object} satrec Rekord satrec
 * @param {Date} poczatek Początek przedziału
 * @param {{latitude: number, longitude: number, height?: number}} obserwator
 * @param {number} godziny Długość przedziału w godzinach
 * @param {number} krokMinut Rozdzielczość próbkowania
 * @returns {Array<{aos: Date, tca: Date, los: Date, maxElevation: number, azimuthTca: number}>}
 */
export function obliczPrzeloty(satrec, poczatek = new Date(), obserwator, godziny = 24, krokMinut = 1) {
  if (!satrec || !obserwator) return [];

  const wynik = [];
  const prog = 10;
  let aktywny = null;
  let poprzedni = null;
  const koniec = poczatek.getTime() + godziny * 60 * 60 * 1000;
  const krokMs = krokMinut * 60000;

  for (let czasMs = poczatek.getTime(); czasMs <= koniec; czasMs += krokMs) {
    const czas = new Date(czasMs);
    const widok = obliczWidoczZObserwatora(satrec, czas, obserwator);
    if (!widok) continue;

    if (!aktywny && widok.elevation > prog) {
      aktywny = {
        aos: poprzedni && poprzedni.elevation <= prog
          ? new Date(poprzedni.czas.getTime() + krokMs * (prog - poprzedni.elevation) / (widok.elevation - poprzedni.elevation))
          : czas,
        tca: czas,
        los: null,
        maxElevation: widok.elevation,
        azimuthTca: widok.azimuth
      };
    } else if (aktywny) {
      if (widok.elevation > aktywny.maxElevation) {
        aktywny.maxElevation = widok.elevation;
        aktywny.tca = czas;
        aktywny.azimuthTca = widok.azimuth;
      }
      if (widok.elevation <= prog) {
        aktywny.los = poprzedni
          ? new Date(poprzedni.czas.getTime() + krokMs * (prog - poprzedni.elevation) / (widok.elevation - poprzedni.elevation))
          : czas;
        wynik.push(aktywny);
        aktywny = null;
      }
    }

    poprzedni = { czas, elevation: widok.elevation };
  }

  if (aktywny) {
    aktywny.los = new Date(koniec);
    wynik.push(aktywny);
  }
  return wynik;
}
