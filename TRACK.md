# TRACK.md — Kronika prac nad STS-Web Tracker

## Krok 1 — Audyt stanu wyjściowego
- Przeskanowano strukturę katalogu i zawartość plików.
- Stwierdzono: puste, nieużywane `js/data.js` i `js/renderer2d.js` (0 B), uszkodzony placeholder CDN `https://cloudflare.com` w `index.html`, brak pliku z kontynentami, brak `#dane-status`, brak śladu orbity i footprintu.
- Zapisano wnioski wstępne do pliku ewaluacji `EVALUATION.md`.

## Krok 2 — Lekkie kontynenty GeoJSON
- Pobrano Natural Earth 110m (`ne_110m_land.geojson`) i zoptymalizowano do `data/land-110m.geojson`.
- Zabiegi: zaokrąglenie współrzędnych do 2 miejsc, usunięcie `properties`, bez konwersji do TopoJSON.
- Wynik: **84 327 B**, 127 feature, 128 pierścieni, 5129 punktów.

## Krok 3 — Świeże dane TLE z CelesTrak (`js/api.js`)
- Podpięto endpoint `https://celestrak.org/NORAD/elements/gp.php?GROUP=stations&FORMAT=tle`.
- Zaimplementowano `parsujTLE`, `pobierzTLE` (`AbortController`, limit 8 s, `cache: 'no-store'`) oraz `pobierzGeoJson` dla lokalnego pliku.
- Potwierdzono CelesTrak: HTTP 200, 11 stacji, `Access-Control-Allow-Origin: *` przy nagłówku `Origin`.

## Krok 4 — Naprawa `index.html` i render kontynentów
- Poprawiono CDN na `https://cdnjs.cloudflare.com/ajax/libs/satellite.js/5.0.0/satellite.min.js`.
- Dodano `<span id="dane-status">` w pasku telemetrii.
- W `js/views/mapView.js` wdrożono projekcję *Equirectangular*, siatkę co 30°, wyróżnienie równika i południka zerowego oraz rysowanie kontynentów w trzech przesunięciach ±szerokość mapy z rozwijaniem długości (`rozwinDlugosc`) — poprawne łączenie przy południku 180°.

## Krok 5 — Porządki i pierwsza ewaluacja end-to-end
- Usunięto puste pliki `js/data.js` i `js/renderer2d.js` (brak referencji).
- Uruchomiono harness Node ze stubem DOM/Canvas, realnym CDN i realnym CelesTrak: 11/11 SGP4, `DANE: CelesTrak (live)`, poprawny `resize`, ~206 tys. wywołań `ctx`.
- Zapisano wyniki do `EVALUATION.md`.

## Krok 6 — Ground track ±90 min i footprint (`js/propagator.js`)
- Dodano `utworzSatrec` (tworzenie `satrec` raz na satelitę) oraz `obliczPozycjeZSatrec` (pozycja geodezyjna + prędkość).
- Dodano `punktyNaKrawedzi` i `obliczSladOrbity`: 181 punktów co 1 minutę (−90..+90 min), zwracanych jako **tablica segmentów** z wstawionymi punktami przecięcia na ±180° — linia nie przecina ekranu.
- Dodano `obliczFootprint`: analityczny promień kątowy ψ = `arccos(R / (R + h))` dla elewacji > 0°, 120 punktów obwodu.
- Zachowano zasadę: `propagator.js` bez DOM i `ctx`, wyłącznie udokumentowane metody `satellite.js`.

## Krok 7 — Render śladu i footprintu (`js/views/mapView.js`, `js/main.js`)
- `rysujSladOrbity`: przeszłość ciągła zieleń `#00ff66`, przyszłość przerywany bursztyn `#ffb000`.
- `rysujFootprint`: półprzezroczyste wypełnienie + przerywany kontur, rysowany w przesunięciach ±szerokość mapy.
- `rysujMape` rozszerzono o `slad` i `footprint`.
- W `js/main.js`: cache `aktywnySatrec`, ślad buforowany i przeliczany co `ODŚWIEŻENIE_SLADU_MS = 15000`, footprint liczony co klatkę.

## Krok 8 — Weryfikacja i naprawa zawijania footprintu
- Test wykrył `RangeError: Longitude radians must be in range [-pi; pi]` z `satellite.degreesLong()` przy podpunkcie 179,5°.
- Naprawa: normalizacja długości obwodu do `[−180°, 180°]` przed konwersją.
- Wyniki: ślad 3 segmenty / 185 punktów (181 + 4 krawędziowe), 0 skoków >180°, footprint ψ = 20,19°, elewacja na obwodzie wg `ecfToLookAngles` −0,01..0,04°, maks. krok x w renderze: kontynenty 25,1 px, footprint 5,7 px, ślad 16,7 px.
- Zaktualizowano `EVALUATION.md` (ocena ~55% roadmapy).

## Krok 9 — Warstwa obliczeniowa dla nowych trybów (`js/propagator.js`)
- `obliczWidoczZObserwatora`: łańcuch `propagate → gstime → eciToEcf → ecfToLookAngles`, zwraca Az `[0°, 360°)`, El, zasięg i flagę `widoczny`.
- `obliczOkregNaKuli`: wydzielenie wspólnej geometrii okręgu (użytej ponownie przez footprint).
- `obliczTerminator`: niskoprecyzyjna efemeryda Słońca (J2000) i pasma nocy dla każdej szerokości: `sin(e) < 0 ⇔ |Δλ − 180°| < arccos(tan φ · tan δ)`.
- **Naprawa projektowa:** pierwsza wersja terminatora używała okręgu o promieniu 90°, co miało osobliwość długości na biegunach (fałszywy cień i skok linii przez mapę); zastąpiono ją reprezentacją pasmową, obsługującą dzień/noc polarną.

## Krok 10 — Nowe widoki w `js/views/`
- `geometria.js`: wyodrębnienie `projekcjaRownoodleglosciowa` i `rozwinDlugosc` ze `mapView.js` na potrzeby wszystkich rendererów 2D.
- `radarView.js`: Skyplot — pierścienie elewacji 0°/30°/60°, promienie azymutu co 30°, przerywana maska elewacji 10°, strony świata, nagłówek z obserwatorem, pozycje satelitów (zieleń nad horyzontem, bursztyn pod).
- `terminatorView.js`: wypełnienie cienia nocy (`fillRect` na pasmach w 3 przesunięciach), dwie krzywe terminatora, znacznik podpunktu Słońca.
- `mapView.js`: importy z `geometria.js` i `terminatorView.js`, re-eksport `projekcjaRownoodleglosciowa`, parametr `terminator` w `rysujMape`.

## Krok 11 — Interfejs i integracja trybów
- `index.html`: przyciski `#btn-mode-map` / `#btn-mode-radar` (klasa `.aktywny`), pola `#obs-lat` / `#obs-lon` z domyślnymi współrzędnymi **Węgorzewo (54,27°N 21,75°E)**, label `#tryb-status`.
- `style.css`: dopasowanie paska kontrolek (flex-wrap, pola numeryczne, stan aktywnego przycisku, kolor bursztynowy statusu).
- `js/main.js`: zmienna `tryb`, `obserwator`, `aktualizujObserwatora()` wywoływana przy starcie, przełączanie renderu `rysujRadar` / `rysujMape`, terminator przeliczany co `ODŚWIEŻENIE_TERMINATORA_MS = 60000`.
- Dodano opcjonalny widok 3D (Three.js), wywoływany jako trzeci tryb renderowania w osobnym canvasie WebGL.

## Krok 12 — Weryfikacja trybów i aktualizacja ewaluacji
- Radar Lokalny: wykryty przelot ISS nad Węgorzewem **EL 47,18°, AZ 210,87°, zasięg 561 km**; Az/El poprawne dla 11/11 stacji.
- Terminator: zgodność z `sin(e_słońca) < 0` **4320/4320** (3 daty) oraz **8100/8100** w późniejszym teście; poprawne bieguny w przesilenia.
- Przełączanie trybów, zmiana satelity, edycja obserwatora i render bez błędów.
- Zaktualizowano `EVALUATION.md` do oceny ~75% roadmapy.

## Krok 13 — Końcowa pełna ewaluacja
- Ponowny przebieg end-to-end: CelesTrak HTTP 200 + CORS `*`, 11 stacji, 11/11 SGP4, 11/11 Az/El, 11/11 śladów bez skoków, footprint, terminator 8100/8100, render mapy i radaru, `resize`, zmiana satelity/obserwatora, **ścieżka awaryjna** (`DANE: TLE zapasowe` przy braku CelesTrak), statyczna kontrola separacji `propagator.js` od DOM.
- Sprostowano liczbę plików w `EVALUATION.md`: **12 plików, 134,5 KB** (10 aplikacyjnych, 121,1 KB + 2 dokumenty).
- Dodano sekcję ograniczeń: brak mnożnika czasu, radar tylko dla aktywnego satelity, brak auto-odświeżania TLE, koszt ~16,7 tys. operacji ścieżki + ~470 `fillRect` na klatkę, brak testów automatycznych i serwera dev.

## Krok 14 — Responsywność i punkt 4 roadmapy
- Naprawiono układ `#app` na pełną wysokość (`100vh` / `100dvh`) oraz dwie strefy przewijania: widok i panel sterowania.
- Pasek telemetrii zamieniono na responsywny CSS Grid z adaptacją do 4 i 2 kolumn.
- Dodano mnożnik czasu `1x / 10x / 100x`, pauzę i osobny zegar symulacji.
- Dodano `obliczPrzeloty()` oraz panel AOS / TCA / LOS dla progu elewacji 10° i horyzontu 24 h.
- Dodano dwa endpointy CelesTrak i lokalny `data/iss-tle.txt` jako ostatnie źródło awaryjne.
- Zaktualizowano `EVALUATION.md` po bieżącej weryfikacji HTTP 403 oraz przejściu na TLE lokalne.

## Stan obecny
- **Zrealizowane (punkty 1–4 roadmapy):** kontynenty + TLE na żywo, ground track ±90 min i footprint, Radar Lokalny, terminator dnia/nocy, mnożnik czasu `1x / 10x / 100x`, pauza, Pass Predictor 24 h oraz lokalne TLE rezerwowe.
- **Pliki projektu:** `index.html`, `style.css`, `data/land-110m.geojson`, `js/main.js`, `js/propagator.js`, `js/api.js`, `js/views/{geometria,mapView,terminatorView,radarView}.js`, `AGENTS.md`, `EVALUATION.md`, `TRACK.md`.

## Krok 16 — Trzeci widok Three.js
- Dodano `js/views/globeView.js` z dynamicznym importem Three.js.
- Dodano osobny canvas `globe-canvas`, przycisk `Kula Ziemska 3D` i przełączanie trybu.
- Widok zawiera kulę, kontury kontynentów, siatkę, ślad orbity, footprint i znaczniki satelity oraz obserwatora.
- Dodano obsługę przeciągania myszy i zoomu rolką.
- Zaktualizowano `AGENTS.md`, `EVALUATION.md` i strukturę projektu.

## Krok 17 — Licencja i dokumentacja publiczna
- Dodano licencję MIT do pliku `LICENSE`.
- Utworzono `README.md` z opisem funkcji, uruchomieniem, zależnościami, strukturą i architekturą.
- Dodano `.gitignore` dla plików systemowych i dzienników.
- Przygotowano projekt do inicjalizacji Git i publikacji na GitHubie.

## Krok 18 — Standalone Vite
- Dodano zależności `vite`, `satellite.js` i `three.js`.
- Usunięto CDN bibliotek z `index.html` i dynamiczny import Three.js.
- Dodano `vite.config.js`, skrypty npm i katalog publicznych danych builda.
- Zbudowano aplikację do katalogu `dist/`.
- Zweryfikowano produkcyjny podgląd Vite, dane live CelesTrak i widok kuli Three.js.
