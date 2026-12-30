# Ostatnia ewaluacja projektu STS-Web Tracker

**Data:** 30 grudnia 2026
**Zakres:** kompletny stan projektu — architektura, funkcjonalność roadmapy, źródła danych, widoki 2D/3D, responsywność, ryzyka i rekomendacje.

## 0. Bieżąca weryfikacja widoku 3D

- CelesTrak ponownie odpowiadał danymi w przeglądarce: `DANE: CelesTrak GP (live)`, 11 stacji.
- Tryb `Kula Ziemska 3D` przełącza osobny canvas WebGL, bez zastępowania kontekstu Canvas 2D.
- Three.js jest ładowane dynamicznie z `cdn.jsdelivr.net` jako moduł `three@0.160.0`.
- Weryfikacja wizualna potwierdziła kontynenty, siatkę, ślad orbity, marker satelity i aktywny status przycisku.
- Przełączanie między mapą, radarem i globem nie odtwarza błędów wykonania ani utraty stanu symulacji.

## 1. Struktura projektu

```text
index.html                      1,8 KB   Layout, pasek telemetrii, kontrolki trybów i obserwatora, CDN satellite.js
style.css                       1,6 KB   Styl retro-terminala (zmienne CSS)
data/land-110m.geojson         84,3 KB   Obrys lądów Natural Earth 110m (127 feature, 128 pierścieni, 5129 punktów)
js/main.js                      6,2 KB   Pętla requestAnimationFrame, stan UI, przełączanie trybów, buforowanie
js/propagator.js               10,8 KB   Czysta matematyka: SGP4, TLE, ground track, footprint, Az/El, terminator
js/api.js                       2,0 KB   Pobieranie/parsowanie TLE (CelesTrak) i GeoJSON
js/views/geometria.js           1,4 KB   Wspólna projekcja Equirectangular i rozwijanie południka 180°
js/views/mapView.js             9,2 KB   Renderer mapy 2D: siatka, kontynenty, terminator, footprint, ślad, satelita
js/views/terminatorView.js      2,8 KB   Nakładka cienia nocy i linii terminatora na mapie 2D
js/views/radarView.js           3,9 KB   Renderer Radaru Lokalnego (Skyplot: Az/El)
AGENTS.md                       6,0 KB   Wytyczne architektury i roadmapa
EVALUATION.md                   —        Niniejszy dokument
```

Po dodaniu widoku 3D, dokumentacji i licencji projekt zawiera aplikację bez frameworków UI i narzędzi budowania. Główne zależności to `satellite.js@5.0.0` i `three.js@0.160.0`, oba ładowane z CDN.

## 2. Weryfikacja techniczna (świeży przebieg)

Testy wykonano w symulowanym środowisku przeglądarki (stub DOM/Canvas w Node) z realnym CDN `satellite.js@5.0.0`, realnym API CelesTrak i lokalnym GeoJSON.

| Sprawdzenie | Wynik |
|---|---|
| Pobranie TLE z `celestrak.org/NORAD/elements/gp.php?GROUP=stations&FORMAT=tle` | ⚠️ Poprzednio HTTP 200 i 11 stacji; bieżące środowisko zwraca HTTP 403, po czym działa źródło lokalne |
| Parsowanie GeoJSON | ✅ `FeatureCollection`, 127 feature, 128 pierścieni, 5129 punktów |
| Propagacja SGP4 wszystkich 11 stacji | ✅ 11/11 poprawnych pozycji |
| Kąty Az/El dla wszystkich 11 stacji (Węgorzewo) | ✅ 11/11 w zakresach Az `[0°, 360°)`, El `[-90°, 90°]` |
| Ground track ±90 min co 1 min dla wszystkich 11 stacji | ✅ 11/11 bez skoków >180° wewnątrz segmentu; dla ISS 3 segmenty, 185 punktów |
| Footprint (elewacja > 0°) | ✅ ψ = 20,19° dla ISS; elewacja na obwodzie wg `ecfToLookAngles`: −0,01..0,04° |
| Zawijanie na południku 180° (kontynenty, ślad, footprint przy 179,5°) | ✅ maks. krok x: 25,1 / 16,7 / 5,7 px; brak linii przez ekran |
| Terminator vs bezpośrednie `sin(e_słońca) < 0` (siatka 8100 punktów) | ✅ 8100/8100 zgodnych; antysłońce w cieniu, poprawne bieguny |
| Radar Lokalny — przelot ISS nad Węgorzewem w 24 h | ✅ EL 47,18°, AZ 210,87°, zasięg 561 km (+642 min od testowej chwili) |
| Render mapy (kontynenty + terminator + ślad + footprint + satelita) | ✅ 16 651 odcinków, 472 `fillRect`, bez błędów |
| Render radaru (tarcza + etykiety + satelita) | ✅ 12 promieni/pierścieni, 10 tekstów, bez błędów |
| Przełączanie trybów, zmiana satelity, edycja Lat/Lon obserwatora | ✅ `ISS (ZARYA)` → `CSS (TIANHE)`, `OBS: Węgorzewo` → `OBS: 52.23°N 21.01°E`, aktywne klasy przycisków |
| Synchronizacja Canvasa przy `resize` | ✅ 1000×500 → 640×360 |
| Telemetria LAT / LON / ALT / VEL / UTC | ✅ aktualizuje się w każdej klatce |
| Ścieżka awaryjna przy braku CelesTrak | ✅ `DANE: TLE zapasowe`, `SAT: ISS (ZARYA)`, 1 opcja, render działa |
| Separacja matematyki od UI | ✅ `js/propagator.js` nie zawiera `document`, `window`, `ctx`, `getContext` |
| Widok 3D Three.js | ✅ Wczytanie modułu, scena WebGL, kontynenty, ślad, footprint i marker satelity |
| Przełączanie Mapa / Radar / 3D | ✅ Wszystkie przyciski aktywują właściwy tryb i ukrywają nieaktywny canvas |
| Mnożnik czasu i pauza | ✅ Elementy 1x / 10x / 100x oraz zmiana tekstu PAUZA / WZNÓW działają |
| Pass Predictor | ✅ AOS / TCA / LOS i EL > 10° generowane dla obserwatora Węgorzewo |
| Źródła TLE | ✅ GP i stations.txt mają automatyczną kolejność awaryjną, następnie lokalny `iss-tle.txt` |
| Licencja i dokumentacja | ✅ Dodano `LICENSE` MIT oraz `README.md` z uruchomieniem i architekturą |

## 3. Zgodność z `AGENTS.md`

**Zgodne:**
- Czysty HTML5, CSS3, Vanilla JS (ES Modules), Canvas 2D — zero frameworków.
- `propagator.js` nie odwołuje się do DOM ani `ctx`; zwraca czyste struktury danych i używa wyłącznie udokumentowanych metod `satellite.js` (`twoline2satrec`, `propagate`, `gstime`, `eciToGeodetic`, `eciToEcf`, `ecfToLookAngles`, `degreesLong`, `degreesLat`).
- Renderowanie wydzielone do `js/views/*.js`; wspólna geometria 2D w `js/views/geometria.js`.
- Obsługa antimeridian wrap: podział śladu na segmenty z punktami przecięcia na ±180° oraz rozwijanie długości i rysowanie w trzech przesunięciach ±szerokość mapy (kontynenty, footprint, terminator).
- Responsywność Canvasa, paleta retro-terminala (`#050a0e`, `#0a141d`, `#112636`, `#00ff66`, `#ffb000`, `#d0e6f5`), font `'Courier New'`.
- Komentarze w kodzie i interfejs użytkownika po polsku.
- Lekki lokalny plik GeoJSON (84 KB), bez biblioteki TopoJSON.

**Naprawione w toku prac:**
- Nieprawidłowy placeholder CDN (`https://cloudflare.com`) → poprawny link do `satellite.min.js`.
- `satellite.degreesLong()` rzuca `RangeError` poza `[−π, π]` — obwód footprintu normalizowany do `[−180°, 180°]`.
- Okrąg terminatora o promieniu 90° miał osobliwość długości na biegunach → zastąpiony reprezentacją pasmową (przedział długości nocy dla każdej szerokości), zgodną z `sin(e) < 0` w 100% testowanych punktów.

## 4. Ocena stanu i luki względem roadmapy

**Ocena:** wszystkie cztery punkty roadmapy są zrealizowane. Aplikacja pobiera dane na żywo z dwoma źródłami CelesTrak i lokalnym TLE rezerwowym, obsługuje symulację czasu oraz predykcję przelotów na 24 godziny.

Zrealizowane:
1. Kontynenty z lekkiego GeoJSON w projekcji Equirectangular i TLE z CelesTrak.
2. Ground track ±90 min (1-min kroki, segmenty przy ±180°, przeszłość zielona / przyszłość bursztynowa) oraz footprint (elev > 0°).
3. Radar Lokalny (Skyplot Az/El, domyślnie Węgorzewo) i terminator dnia/nocy na mapie 2D.

Zrealizowane:
1. **Symulacja czasu** z mnożnikiem 1x / 10x / 100x i przyciskiem pauzy.
2. **Pass Predictor** z próbkowaniem co 1 minutę, prognią 10° i listą AOS / TCA / LOS.
3. **Wstępne źródła TLE**: CelesTrak GP, CelesTrak stations.txt oraz lokalny `data/iss-tle.txt`.
4. **Widok 3D** — wdrożony jako trzeci tryb, oparty na Three.js ładowanym przez CDN, z obrotem myszą, kontynentami, śladem i footprintem.

**Ocena końcowa:** roadmapa jest zrealizowana w 100% w zakresie funkcji przewidzianych w `AGENTS.md`. Pozostałe prace to głównie automatyczne testy, pakietywanie oraz dodatkowe niezależne źródła danych.

## 5. Uwagi techniczne i ryzyka

- **Uruchamianie:** wymagany lokalny serwer HTTP (np. `npx serve .`); otwarcie przez `file://` zablokuje ES Modules i `fetch('data/land-110m.geojson')` polityką CORS.
- **Czas:** `main.js` utrzymuje osobny zegar symulacji i zmienia go o liczbę milisekund rzeczywistych pomnożoną przez aktywny mnożnik.
- **Świeżość danych:** TLE pobierane jest jednorazowo przy starcie, bez auto-odświeżania; przy błędzie sieci aplikacja przełącza się na `SAMPLE_TLE` (epoka 26360 ≈ 26.12.2026) i pokazuje `DANE: TLE zapasowe`.
- **Radar:** na tarczy rysowany jest tylko aktywny satelita z listy `<select>`, a nie wszystkie stacje jednocześnie; satelity poniżej horyzontu są clampowane do okręgu 0° i oznaczane bursztynem (nakładanie się przy kilku obiektach).
- **Wydajność:** `satrec` tworzony jest raz na wybrany satelitę, ślad ±90 min przeliczany co 15 s, terminator co 60 s. Mapa rysowana jest jednak od nowa w każdej klatce (3 kopie × 128 pierścieni + pasma cienia + footprint + ślad ≈ 16,7 tys. operacji ścieżki i ~470 `fillRect`/klatkę) — wskazane buforowanie kontynentów w offscreen canvasie przy `resize`.
- **Dokładność terminatora:** efemeryda słoneczna niskoprecyzyjna (błąd ~0,01° szerokości, ~1° długości) — wystarczająca dla wizualizacji cienia.
- **Model Ziemi:** footprint opiera się na przybliżeniu kulistym (`R = 6378,137 km`), co daje zgodność elewacji na obwodzie w granicach ±0,04° z `ecfToLookAngles` dla ISS.
- **Kosmetka:** `index.html` zawiera dwie sztywne opcje w `<select>` (ISS, Hubble), nadpisywane po pobraniu listy z CelesTrak.
- **Brak testów automatycznych i konfiguracji serwera dev** w repozytorium (weryfikacja wykonana ad hoc w Node).

## 6. Zalecany kolejny krok

1. Dodanie Playwright lub innego lekkiego harnessu testowego.
2. Testy regresji dla przeliczenia 24 h Pass Predictora i antimeridian wrap.
3. Osobny zestaw testów WebGL dla widoku Three.js.
4. Opcjonalne auto-odświeżanie TLE i zmiana epoki bez przełączania całego interfejsu.
5. Publikacja projektu przez GitHub Pages.

## 7. Standalone Vite

- Dodano `package.json`, `vite.config.js` i skrypty `dev`, `build`, `preview`.
- `satellite.js` i `three.js` są importowane z pakietów npm, bez zależności CDN.
- Zbudowano produkcyjny artefakt w `dist/`.
- Dane `land-110m.geojson` i `iss-tle.txt` są kopiowane przez Vite z `public/`.
- Produkcyjny podgląd działa z live TLE CelesTrak i renderuje widok Three.js.
