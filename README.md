# STS-Web Tracker

Lekki tracker satelitów działający w przeglądarce, inspirowany klasycznym terminalem STSplus. Projekt korzysta z czystego HTML5, CSS3 i Vanilla JavaScript — bez frameworków UI i systemu budowania.

**Wersja:** `1.0.0`  
**Ostatnia aktualizacja:** `31 grudnia 2026`

![Widok mapy świata STS-Web Tracker](docs/screenshots/sts-web-tracker.png)

## Aktualny status

| Obszar | Status | Uwagi |
|---|---|---|
| Mapa 2D | działa | Kontynenty, siatka, ślad orbity, footprint i terminator |
| Radar lokalny | działa | Azymut i elewacja względem obserwatora |
| Kula Ziemska 3D | działa | Three.js, obrót myszą i zoom rolką |
| Symulacja czasu | działa | Mnożniki 1x, 10x i 100x oraz pauza |
| Pass Predictor | działa | Przeloty EL > 10° w kolejnych 24 godzinach |
| Dane live TLE | częściowo zależne od sieci | CelesTrak może być niedostępny przez HTTP 403 |
| Lokalny fallback TLE | działa | Ostatecznie używany jest rekord ISS z `public/data/iss-tle.txt` |
| Responsywność | działa częściowo | Widoki i kontrolki są responsywne, ale wymagają dalszych testów na małych ekranach |
| Testy automatyczne | nie są wdrożone | Obecna ewaluacja opiera się głównie na testach manualnych i przeglądarkowych |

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

Serwer deweloperski domyślnie działa pod adresem podanym przez Vite, zwykle:

```text
http://localhost:5173/
```

Do jawnego uruchomienia na dostępnej pętli adresowej i portcie:

```powershell
npm run dev -- --host 127.0.0.1 --port 8767
```

Do utworzenia statycznego builda:

```powershell
npm run build
npm run preview
```

Podgląd builda domyślnie wykorzystuje osobny adres Vite, zwykle `http://localhost:4173/`. Gotowe pliki aplikacji trafiają do katalogu `dist/` i mogą być wdrożone na GitHub Pages lub dowolnym serwerze statycznym.

## Wymagania środowiska

- Node.js 20 lub nowszy.
- npm 10 lub nowszy.
- Lokalny serwer HTTP; bezpośrednie otwarcie `index.html` przez `file://` nie obsługuje wymaganych modułów ES i publicznych danych.
- Współczesna przeglądarka z HTML Canvas 2D i WebGL.
- Zalecane Chrome lub Edge z włączoną obsługą WebGL 2.
- Dostęp do internetu dla danych live CelesTrak oraz aktualizacji npm.

Projekt działa offline jako statyczna aplikacja z lokalnym TLE i GeoJSON, ale bez danych live CelesTrak nie pobierze świeżego zestawu satelitów.

## Dane CelesTrak i fallback

Źródła TLE są próbowane w kolejności:

1. `celestrak.org/NORAD/elements/gp.php?GROUP=stations&FORMAT=tle`
2. `celestrak.org/NORAD/elements/stations.txt`
3. `public/data/iss-tle.txt`

Każde źródło ma limit 8 sekund. Jeśli obydwa endpointy CelesTrak zwrócą HTTP 403, timeout, błąd sieci lub niepoprawną odpowiedź, aplikacja przechodzi na zapisany lokalnie rekord ISS i pokazuje `DANE: TLE lokalne`.

Ograniczenia:

- TLE pobierane są jednorazowo podczas startu i nie są automatycznie odświeżane.
- Dane CelesTrak mogą być niedostępne w środowisku przeglądarkowym ze względu na 403, CORS, blokadę sieciową lub status usługi.
- Lokalny rekord ISS ma ograniczoną epokę i nie należy go traktować jako bieżącej danej orbitowania ISS.
- TLE muszą być aktualne dla dokładnej propagacji; im starsza epoka, tym większy błąd pozycji i przelotów.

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
data/
  land-110m.geojson
  iss-tle.txt
public/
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
docs/
  screenshots/
    sts-web-tracker.png
```

## Architektura

- `propagator.js` zawiera czystą matematykę i nie odwołuje się do DOM ani Canvas.
- Moduły `js/views/` odpowiadają za renderowanie przekazanych danych.
- `main.js` zarządza symulacją, UI, buforami i przełączaniem widoków.
- Ground track dzieli punkty przy przejściu przez południk 180°, aby nie rysować poziomego skoku przez ekran.
- Geometria Ziemi opiera się na przybliżeniu kulistym.

## Ewaluacja

Pełny opis wyników technicznych, zgodności z [AGENTS.md](AGENTS.md), ograniczeń i rekomendacji znajduje się w [EVALUATION.md](EVALUATION.md). Historia prac jest zapisana w [TRACK.md](TRACK.md).

## Znane błędy i luki

- Brak automatycznych testów Playwright oraz testów jednostkowych.
- Brak automatycznego odświeżania TLE podczas długiej sesji.
- Widok radarowy pokazuje tylko aktywny satelitę.
- Lista stacji zależy od tego, czy CelesTrak zwróci pełną odpowiedź.
- Lokalny `ISS (ZARYA)` jest jedynym satelitą ostatecznego fallbacku.
- Terminator używa uproszczonej efemerydy słonecznej i przybliżenia Ziemi kulą.
- Footprint i predykcja korzystają z modelu kulistego Ziemi, nie elipsoidy WGS84.
- Pass Predictor podaje dane co 1 minutę; AOS, TCA i LOS są interpolowane z kroków próbkowania.
- Widok 3D nie renderuje terminatora ani pełnego footprintu jako powierzchni, ale pokazuje ślad, marker i obwód footprintu.
- Wymagane jest dalsze testowanie responsywności i wydajności na urządzeniach mobilnych oraz kartach bez WebGL.
- Panel przelotów może wymagać przewijania na małych lub niskich ekranach.

## Licencja

Projekt udostępniono na licencji [MIT](LICENSE).
