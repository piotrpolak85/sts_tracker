// Renderer Radar Lokalnego (Skyplot): widok nieba w układzie Azymut / Elewacja.

const KOLOR_TLA = '#050a0e';
const KOLOR_SIATKI = '#112636';
const KOLOR_OSI = 'rgba(0, 255, 102, 0.22)';
const KOLOR_SATELITY = '#00ff66';
const KOLOR_NIEWIDOCZNY = '#ffb000';
const KOLOR_TEKST = '#d0e6f5';
const KOLOR_MASKY = 'rgba(255, 176, 0, 0.50)';
const CZCIONKA = '"Courier New", Courier, monospace';

/**
 * Zamienia azymut i elewację na współrzędne pikselowe tarczy.
 * Azymut 0° (północ) w górę, 90° (wschód) w prawo, zenit (90°) w środku.
 * @param {number} azymut Stopnie [0, 360)
 * @param {number} elewacja Stopnie [-90, 90]
 * @param {number} cx Środek X
 * @param {number} cy Środek Y
 * @param {number} promien Promień horyzontu
 * @returns {{x: number, y: number}}
 */
function pozycjaNaTarczy(azymut, elewacja, cx, cy, promien) {
  const odleglosc = promien * (90 - Math.max(0, Math.min(90, elewacja))) / 90;
  const kat = (azymut - 90) * Math.PI / 180;
  return {
    x: cx + odleglosc * Math.cos(kat),
    y: cy + odleglosc * Math.sin(kat)
  };
}

/**
 * Rysuje niebo z perspektywy obserwatora: pierścienie elewacji, podziały azymutu,
 * maskę elewacji 10° oraz pozycje satelitów.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{satelity: Array, obserwator: {latitude: number, longitude: number}, szerokosc: number, wysokosc: number}} dane
 */
export function rysujRadar(ctx, { satelity = [], obserwator, szerokosc, wysokosc }) {
  ctx.fillStyle = KOLOR_TLA;
  ctx.fillRect(0, 0, szerokosc, wysokosc);

  const cx = szerokosc / 2;
  const cy = wysokosc / 2;
  const promien = Math.max(40, Math.min(szerokosc, wysokosc) / 2 - 44);

  ctx.save();
  ctx.font = `12px ${CZCIONKA}`;
  ctx.textAlign = 'center';

  // Pierścienie elewacji: horyzont 0°, 30°, 60°
  ctx.strokeStyle = KOLOR_SIATKI;
  ctx.lineWidth = 1;
  for (const el of [0, 30, 60]) {
    const r = promien * (90 - el) / 90;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = KOLOR_SIATKI;
    ctx.fillText(`${el}°`, cx + 4, cy - r + 12);
  }

  // Promienie azymutu co 30°
  for (const az of [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330]) {
    const p = pozycjaNaTarczy(az, 0, cx, cy, promien);
    ctx.strokeStyle = az % 90 === 0 ? KOLOR_OSI : KOLOR_SIATKI;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }

  // Maska minimalnej elewacji 10° (próg przelotu w Pass Predictorze)
  const rMaska = promien * 80 / 90;
  ctx.strokeStyle = KOLOR_MASKY;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.arc(cx, cy, rMaska, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Oznaczenia stron świata
  ctx.fillStyle = KOLOR_TEKST;
  const kierunki = [[0, 'N'], [90, 'E'], [180, 'S'], [270, 'W']];
  for (const [az, etykieta] of kierunki) {
    const p = pozycjaNaTarczy(az, 0, cx, cy, promien + 18);
    ctx.fillText(etykieta, p.x, p.y + 4);
  }

  // Nagłówek z współrzędnymi obserwatora
  ctx.textAlign = 'left';
  ctx.fillStyle = KOLOR_SATELITY;
  ctx.fillText('RADAR LOKALNY (AZ / EL)', 16, 22);
  ctx.fillStyle = KOLOR_TEKST;
  ctx.fillText(
    `OBS: ${obserwator.latitude.toFixed(2)}°N ${obserwator.longitude.toFixed(2)}°E`,
    16, 38
  );

  // Satelity
  ctx.textAlign = 'left';
  for (const sat of satelity) {
    const widoczny = sat.elevation > 0;
    const p = pozycjaNaTarczy(sat.azimuth, sat.elevation, cx, cy, promien);
    ctx.strokeStyle = widoczny ? KOLOR_SATELITY : KOLOR_NIEWIDOCZNY;
    ctx.fillStyle = widoczny ? KOLOR_SATELITY : KOLOR_NIEWIDOCZNY;
    ctx.lineWidth = 1;

    ctx.beginPath();
    ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillText(
      `${sat.nazwa} AZ:${sat.azimuth.toFixed(0)}° EL:${sat.elevation.toFixed(0)}°`,
      p.x + 11, p.y - 8
    );
  }

  ctx.restore();
}
