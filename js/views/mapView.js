// Renderer mapy świata w odwzorowaniu walcowym równoodległościowym (Equirectangular).
// Moduł odpowiada wyłącznie za parsowanie geometrii GeoJSON i rysowanie na przekazanym kontekście ctx.

import { projekcjaRownoodleglosciowa, rozwinDlugosc } from './geometria.js';
import { rysujTerminator } from './terminatorView.js';

export { projekcjaRownoodleglosciowa };

const KOLOR_TLA = '#050a0e';
const KOLOR_LADU = '#0a141d';
const KOLOR_KONTURU = 'rgba(0, 255, 102, 0.45)';
const KOLOR_SIATKI = '#112636';
const KOLOR_OSI = 'rgba(0, 255, 102, 0.22)';
const KOLOR_SATELITY = '#00ff66';
const KOLOR_ETYKIETY = '#ffb000';
const KOLOR_SLADU_PRZESZLEGO = '#00ff66';
const KOLOR_SLADU_PRZYSZLEGO = '#ffb000';
const KOLOR_FOOTPRINT_WYPELNIENIE = 'rgba(0, 255, 102, 0.10)';
const KOLOR_FOOTPRINT_KONTUR = 'rgba(0, 255, 102, 0.55)';

/**
 * Wyciąga z dokumentu GeoJSON płaską listę pierścieni współrzędnych [lon, lat].
 * Obsługuje FeatureCollection, Feature oraz geometrie Polygon / MultiPolygon.
 * @param {object} geoJson Sparsowany dokument GeoJSON
 * @returns {number[][][]}
 */
export function odczytajPierscienie(geoJson) {
  if (!geoJson || typeof geoJson !== 'object') return [];

  const pierscienie = [];
  const dodajGeometrie = (geom) => {
    if (!geom) return;
    if (geom.type === 'GeometryCollection') {
      (geom.geometries || []).forEach(dodajGeometrie);
    } else if (geom.type === 'Polygon') {
      (geom.coordinates || []).forEach(ring => pierscienie.push(ring));
    } else if (geom.type === 'MultiPolygon') {
      (geom.coordinates || []).forEach(poly => poly.forEach(ring => pierscienie.push(ring)));
    }
  };

  if (geoJson.type === 'FeatureCollection') {
    (geoJson.features || []).forEach(f => dodajGeometrie(f.geometry));
  } else if (geoJson.type === 'Feature') {
    dodajGeometrie(geoJson.geometry);
  } else {
    dodajGeometrie(geoJson);
  }

  return pierscienie;
}

/**
 * Rysuje siatkę współrzędnych co 30° w stylu retro-terminala.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} szerokosc
 * @param {number} wysokosc
 */
export function rysujSiatke(ctx, szerokosc, wysokosc) {
  ctx.save();
  ctx.lineWidth = 1;
  ctx.strokeStyle = KOLOR_SIATKI;

  for (let lon = -150; lon <= 150; lon += 30) {
    const { x } = projekcjaRownoodleglosciowa(lon, 0, szerokosc, wysokosc);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, wysokosc);
    ctx.stroke();
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    const { y } = projekcjaRownoodleglosciowa(0, lat, szerokosc, wysokosc);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(szerokosc, y);
    ctx.stroke();
  }

  // Wyróżnienie równika (0°) i południka zerowego (0°)
  ctx.strokeStyle = KOLOR_OSI;
  const rownik = projekcjaRownoodleglosciowa(0, 0, szerokosc, wysokosc);
  ctx.beginPath();
  ctx.moveTo(0, rownik.y);
  ctx.lineTo(szerokosc, rownik.y);
  ctx.moveTo(rownik.x, 0);
  ctx.lineTo(rownik.x, wysokosc);
  ctx.stroke();
  ctx.restore();
}

/**
 * Parsuje GeoJSON i rysuje kontury kontynentów w projekcji Equirectangular.
 * Rysowanie odbywa się w trzech kopiach przesuniętych o ±szerokość mapy,
 * dzięki czemu obrysy przecinające południk 180° łączą się poprawnie na obu krawędziach.
 * @param {CanvasRenderingContext2D} ctx Kontekst Canvasa
 * @param {object} geoJson Sparsowany plik GeoJSON z kontynentami
 * @param {number} szerokosc Szerokość Canvasa w pikselach
 * @param {number} wysokosc Wysokość Canvasa w pikselach
 */
export function rysujKontynenty(ctx, geoJson, szerokosc, wysokosc) {
  const pierscienie = odczytajPierscienie(geoJson);
  if (!pierscienie.length) return;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, szerokosc, wysokosc);
  ctx.clip();
  ctx.lineWidth = 1;
  ctx.lineJoin = 'round';

  for (const przesuniecie of [-szerokosc, 0, szerokosc]) {
    for (const pierscien of pierscienie) {
      const punkty = rozwinDlugosc(pierscien);
      if (punkty.length < 3) continue;

      ctx.beginPath();
      for (let i = 0; i < punkty.length; i++) {
        const { x, y } = projekcjaRownoodleglosciowa(punkty[i][0], punkty[i][1], szerokosc, wysokosc);
        if (i === 0) ctx.moveTo(x + przesuniecie, y);
        else ctx.lineTo(x + przesuniecie, y);
      }
      ctx.closePath();
      ctx.fillStyle = KOLOR_LADU;
      ctx.fill();
      ctx.strokeStyle = KOLOR_KONTURU;
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * Rysuje ślad orbity (segmenty z podziałem na południku 180°).
 * Przeszłość: ciągła zieleń, przyszłość: przerywany bursztyn.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Array<Array<{latitude: number, longitude: number, przyszlosc: boolean}>>} segmenty
 * @param {number} szerokosc
 * @param {number} wysokosc
 */
export function rysujSladOrbity(ctx, segmenty, szerokosc, wysokosc) {
  if (!segmenty || !segmenty.length) return;

  ctx.save();
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';

  for (const segment of segmenty) {
    if (segment.length < 2) continue;

    // Podział segmentu na ciągi o tym samym kolorze (granica teraźniejszości)
    let start = 0;
    while (start < segment.length - 1) {
      const przyszlosc = Boolean(segment[start + 1].przyszlosc);
      let koniec = start + 1;
      while (koniec < segment.length - 1 && Boolean(segment[koniec + 1].przyszlosc) === przyszlosc) {
        koniec++;
      }

      ctx.strokeStyle = przyszlosc ? KOLOR_SLADU_PRZYSZLEGO : KOLOR_SLADU_PRZESZLEGO;
      ctx.setLineDash(przyszlosc ? [6, 4] : []);
      ctx.beginPath();
      for (let i = start; i <= koniec; i++) {
        const { x, y } = projekcjaRownoodleglosciowa(segment[i].longitude, segment[i].latitude, szerokosc, wysokosc);
        if (i === start) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      start = koniec;
    }
  }

  ctx.setLineDash([]);
  ctx.restore();
}

/**
 * Rysuje footprint satelity — obszar na Ziemi widoczny pod elewacją > 0°.
 * Przesunięcia o ±szerokość mapy zapewniają poprawne zawijanie na południku 180°.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{obwod: number[][]}|null} footprint Obwód w stopniach [lon, lat]
 * @param {number} szerokosc
 * @param {number} wysokosc
 */
export function rysujFootprint(ctx, footprint, szerokosc, wysokosc) {
  if (!footprint || !footprint.obwod || footprint.obwod.length < 3) return;

  const punkty = rozwinDlugosc(footprint.obwod);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, szerokosc, wysokosc);
  ctx.clip();
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);

  for (const przesuniecie of [-szerokosc, 0, szerokosc]) {
    ctx.beginPath();
    for (let i = 0; i < punkty.length; i++) {
      const { x, y } = projekcjaRownoodleglosciowa(punkty[i][0], punkty[i][1], szerokosc, wysokosc);
      if (i === 0) ctx.moveTo(x + przesuniecie, y);
      else ctx.lineTo(x + przesuniecie, y);
    }
    ctx.closePath();
    ctx.fillStyle = KOLOR_FOOTPRINT_WYPELNIENIE;
    ctx.fill();
    ctx.strokeStyle = KOLOR_FOOTPRINT_KONTUR;
    ctx.stroke();
  }

  ctx.setLineDash([]);
  ctx.restore();
}

/**
 * Rysuje znacznik satelity z celownikiem i etykietą.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{latitude: number, longitude: number}} pozycja Pozycja geodezyjna w stopniach
 * @param {number} szerokosc
 * @param {number} wysokosc
 * @param {string} etykieta Tekst obok satelity
 */
export function rysujSatelite(ctx, pozycja, szerokosc, wysokosc, etykieta = '') {
  if (!pozycja) return;
  const { x, y } = projekcjaRownoodleglosciowa(pozycja.longitude, pozycja.latitude, szerokosc, wysokosc);

  ctx.save();
  ctx.strokeStyle = KOLOR_SATELITY;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x, y, 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - 15, y); ctx.lineTo(x - 5, y);
  ctx.moveTo(x + 5, y); ctx.lineTo(x + 15, y);
  ctx.moveTo(x, y - 15); ctx.lineTo(x, y - 5);
  ctx.moveTo(x, y + 5); ctx.lineTo(x, y + 15);
  ctx.stroke();

  ctx.fillStyle = KOLOR_SATELITY;
  ctx.beginPath();
  ctx.arc(x, y, 3, 0, Math.PI * 2);
  ctx.fill();

  if (etykieta) {
    ctx.font = '12px "Courier New", Courier, monospace';
    ctx.fillStyle = KOLOR_ETYKIETY;
    ctx.fillText(etykieta, x + 16, y - 10);
  }
  ctx.restore();
}

/**
 * Kompletny render widoku mapy: tło, siatka, kontynenty, footprint, ślad orbity i satelity.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{geoJson: object|null, terminator: object|null, slad: Array, footprint: object|null, satelity: Array, szerokosc: number, wysokosc: number}} dane
 */
export function rysujMape(ctx, { geoJson, terminator = null, slad = [], footprint = null, satelity = [], szerokosc, wysokosc }) {
  ctx.fillStyle = KOLOR_TLA;
  ctx.fillRect(0, 0, szerokosc, wysokosc);

  rysujSiatke(ctx, szerokosc, wysokosc);
  if (geoJson) rysujKontynenty(ctx, geoJson, szerokosc, wysokosc);
  if (terminator) rysujTerminator(ctx, terminator, szerokosc, wysokosc);
  if (footprint) rysujFootprint(ctx, footprint, szerokosc, wysokosc);
  rysujSladOrbity(ctx, slad, szerokosc, wysokosc);
  satelity.forEach(s => rysujSatelite(ctx, s.pozycja, szerokosc, wysokosc, s.etykieta || ''));
}
