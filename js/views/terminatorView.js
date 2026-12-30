// Renderer terminatora dnia i nocy na mapie 2D (nakładka na widok mapy świata).

import { projekcjaRownoodleglosciowa } from './geometria.js';

const KOLOR_NOCY = 'rgba(2, 6, 18, 0.62)';
const KOLOR_GRANICY = 'rgba(255, 176, 0, 0.55)';
const KOLOR_SLONCA = '#ffb000';

/**
 * Rysuje cień nocnej półkuli Ziemi oraz linię terminatora na podstawie pasm
 * z obliczTerminator(). Przesunięcia o ±szerokość mapy zapewniają poprawne
 * zawijanie na południku 180° oraz obsługę dnia/nocy polarnej.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{latSlonca: number, lonSlonca: number, pasma: number[][]}|null} terminator
 * @param {number} szerokosc
 * @param {number} wysokosc
 */
export function rysujTerminator(ctx, terminator, szerokosc, wysokosc) {
  if (!terminator || !terminator.pasma || terminator.pasma.length < 2) return;

  const pasma = terminator.pasma;
  const wysokoscPasma = wysokosc / (pasma.length - 1);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, szerokosc, wysokosc);
  ctx.clip();

  // Wypełnienie cienia: dla każdej szerokości przedział [lewa, prawa] wokół antysłońca
  ctx.fillStyle = KOLOR_NOCY;
  for (const [lat, lewa, prawa] of pasma) {
    if (prawa - lewa <= 0) continue; // dzień polarny
    const p1 = projekcjaRownoodleglosciowa(lewa, lat, szerokosc, wysokosc);
    const p2 = projekcjaRownoodleglosciowa(prawa, lat, szerokosc, wysokosc);
    for (const przesuniecie of [-szerokosc, 0, szerokosc]) {
      ctx.fillRect(p1.x + przesuniecie, p1.y - wysokoscPasma / 2, p2.x - p1.x, wysokoscPasma + 0.6);
    }
  }

  // Dwie krzywe graniczne terminatora (lewa i prawa krawędź pasma nocy)
  ctx.strokeStyle = KOLOR_GRANICY;
  ctx.lineWidth = 1;
  for (const indeks of [1, 2]) {
    for (const przesuniecie of [-szerokosc, 0, szerokosc]) {
      ctx.beginPath();
      for (let i = 0; i < pasma.length; i++) {
        const { x, y } = projekcjaRownoodleglosciowa(pasma[i][indeks], pasma[i][0], szerokosc, wysokosc);
        if (i === 0) ctx.moveTo(x + przesuniecie, y);
        else ctx.lineTo(x + przesuniecie, y);
      }
      ctx.stroke();
    }
  }

  // Znacznik podpunktu Słońca (środek oświetlonej półkuli)
  const slonce = projekcjaRownoodleglosciowa(terminator.lonSlonca, terminator.latSlonca, szerokosc, wysokosc);
  ctx.strokeStyle = KOLOR_SLONCA;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(slonce.x, slonce.y, 8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(slonce.x - 12, slonce.y); ctx.lineTo(slonce.x - 4, slonce.y);
  ctx.moveTo(slonce.x + 4, slonce.y); ctx.lineTo(slonce.x + 12, slonce.y);
  ctx.moveTo(slonce.x, slonce.y - 12); ctx.lineTo(slonce.x, slonce.y - 4);
  ctx.moveTo(slonce.x, slonce.y + 4); ctx.lineTo(slonce.x, slonce.y + 12);
  ctx.stroke();
  ctx.restore();
}
