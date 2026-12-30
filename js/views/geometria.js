// Wspólne funkcje geometryczne dla rendererów 2D (projekcja i zawijanie południka 180°).

/**
 * Konwersja współrzędnych geograficznych (stopnie) na piksele Canvasa.
 * @param {number} dlugosc Długość geograficzna w stopniach (-180..180)
 * @param {number} szerokoscGeogr Szerokość geograficzna w stopniach (-90..90)
 * @param {number} szerokosc Szerokość Canvasa w pikselach
 * @param {number} wysokosc Wysokość Canvasa w pikselach
 * @returns {{x: number, y: number}}
 */
export function projekcjaRownoodleglosciowa(dlugosc, szerokoscGeogr, szerokosc, wysokosc) {
  return {
    x: ((dlugosc + 180) / 360) * szerokosc,
    y: ((90 - szerokoscGeogr) / 180) * wysokosc
  };
}

/**
 * Rozwija pierścień tak, aby kolejne długości geograficzne nigdy nie różniły się o > 180°.
 * Zapobiega to poziomym liniom przy przejściu przez południk 180°.
 * @param {number[][]} pierscien Tablica punktów [lon, lat]
 * @returns {number[][]}
 */
export function rozwinDlugosc(pierscien) {
  const wynik = [];
  let przesuniecie = 0;
  for (let i = 0; i < pierscien.length; i++) {
    const [lon, lat] = pierscien[i];
    if (i > 0) {
      const poprzedni = pierscien[i - 1][0] + przesuniecie;
      while (lon + przesuniecie - poprzedni > 180) przesuniecie -= 360;
      while (lon + przesuniecie - poprzedni < -180) przesuniecie += 360;
    }
    wynik.push([lon + przesuniecie, lat]);
  }
  return wynik;
}
