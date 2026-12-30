# STS-Web Tracker

Lekki tracker satelitów działający w przeglądarce, inspirowany klasycznym terminalem STSplus. Projekt korzysta z czystego HTML5, CSS3 i Vanilla JavaScript — bez frameworków UI i systemu budowania.

## Funkcje

- Mapa świata w projekcji Equirectangular z lekkim GeoJSON kontynentów.
- Aktualne TLE pobierane z CelesTrak z dwiema ścieżkami awaryjnymi.
- Lokalny fallback TLE ISS.
- Propagacja SGP4/SDP4 przez bibliotekę `satellite.js`.
- Ground track orbity na następne i poprzednie 90 minut.
- Footprint widoczności satelity.
- Terminator dnia i nocy.
- Radar lokalny Azymut / Elewacja.
- Trójwymiarowa kula Ziemska Three.js z obrotem myszą i przybliżeniem rolką.
- Symulacja czasu z mnożnikiem 1x, 10x i 100x oraz pauzą.
- Pass Predictor na 24 godziny z wartościami AOS, TCA, LOS i maksymalną elewacją.
- Responsywny pasek telemetrii i panel sterowania.

## Widoki

### Mapa świata

Wyświetla kontynenty, siatkę geograficzną, ślad orbity, footprint, terminator oraz pozycję aktywnego satelity.

### Radar lokalny

Pokazuje pozycję aktywnego satelity w układzie biegunowym Az / El względem zadanych współrzędnych obserwatora.

### Kula Ziemska 3D

Renderuje scenę WebGL przy użyciu Three.js. Umożliwia obrót kuli przeciągnięciem myszy i zmianę przybliżenia kółkiem myszy.

## Uruchamianie

Projekt używa Vite:

```powershell
npm install
npm run dev
```

Do utworzenia statycznego builda:

```powershell
npm run build
npm run preview
```

Gotowe pliki aplikacji trafiają do katalogu `dist/` i mogą być wdrożone na GitHub Pages lub dowolnym serwerze statycznym.

## Zależności zewnętrzne

- `satellite.js` z npm — propagacja orbitalna.
- `three.js` z npm — renderowanie globu 3D.
- `vite` z npm — serwer deweloperski i bundler statycznej aplikacji.
- [CelesTrak](https://celestrak.org/) — dane TLE.

## Struktura

```text
index.html
style.css
package.json
vite.config.js
AGENTS.md
EVALUATION.md
TRACK.md
LICENSE
package.json
vite.config.js
data/
  land-110m.geojson
  iss-tle.txt
js/
  main.js
  api.js
  propagator.js
  views/
    geometria.js
    mapView.js
    radarView.js
    terminatorView.js
    globeView.js
```

## Architektura

- `propagator.js` zawiera czystą matematykę i nie odwołuje się do DOM ani Canvas.
- Moduły `js/views/` odpowiadają za renderowanie przekazanych danych.
- `main.js` zarządza symulacją, UI, buforami i przełączaniem widoków.
- Ground track dzieli punkty przy przejściu przez południk 180°, aby nie rysować poziomego skoku przez ekran.
- Geometria Ziemi opiera się na przybliżeniu kulistym.

## Ewaluacja

Pełny opis wyników technicznych, zgodności z [AGENTS.md](AGENTS.md), ograniczeń i rekomendacji znajduje się w [EVALUATION.md](EVALUATION.md). Historia prac jest zapisana w [TRACK.md](TRACK.md).

## Licencja

Projekt udostępniono na licencji [MIT](LICENSE).
