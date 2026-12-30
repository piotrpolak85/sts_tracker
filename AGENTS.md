# AGENTS.md — Wytyczne dla AI (STS-Web Tracker)

## 1. Opis Projektu i Filozofia
**STS-Web Tracker** to lekki, przeglądarkowy symulator i tracker satelitów w czasie rzeczywistym, inspirowany klasycznym programem STSplus. 
* **Główna zasada:** Zero ciężkich frameworków UI (React, Vue, Webpack itp.). Używamy czystego HTML5, CSS3 i nowoczesnego Vanilla JavaScript (ES6+ Modules). Tryb 3D używa lekkiej biblioteki Three.js ładowanej przez CDN.
* **Cel architektury:** Małe, izolowane moduły, dzięki którym cały kontekst mieści się w oknie modelu bez gubienia zależności.

## 2. Struktura Katalogów
Projekt utrzymuje płaską, przewidywalną hierarchię plików:
```text
/
├── index.html          # Główny layout, pasek telemetrii, kontrolki, ładowanie CDN
├── style.css           # Styl retro-terminala (zmienne CSS, ciemny motyw, monospace)
├── AGENTS.md           # Ten plik (instrukcje kontekstowe dla AI)
├── data/               # Statyczne pliki danych (np. lekki GeoJSON z kontynentami)
└── js/
    ├── main.js         # Główna pętla aplikacji (requestAnimationFrame), stan UI, obsługa Canvas
    ├── propagator.js   # Czysta matematyka orbitalna (wrapper na satellite.js, TLE, obliczenia)
    ├── api.js          # Pobieranie i parsowanie świeżych danych TLE (np. CelesTrak)
    └── views/          # Niezależne renderery widoków na Canvas
        ├── mapView.js      # Mapa świata 2D (Equirectangular), ground track, footprint, terminator
        ├── radarView.js    # Radar lokalny (Skyplot: Azymut / Elewacja dla obserwatora)
        └── globeView.js    # Trójwymiarowa kula Ziemska Three.js
```

## 3. Stos Technologiczny i Zależności
* **Język:** Vanilla JavaScript (ES Modules: `import` / `export`).
* **Renderowanie:** HTML5 Canvas 2D oraz WebGL przez Three.js dla trybu globu.
* **Biblioteki aplikacyjne:**
  * `satellite.js` — propagacja orbitalna SGP4/SDP4, instalowana przez npm i importowana przez `propagator.js`.
  * `three.js` — renderowanie sceny 3D, instalowane przez npm i importowane przez `globeView.js`.

## 4. Złote Zasady Kodowania (KRYTYCZNE)

### A. Oddzielaj matematykę od rysowania
* Pliki obliczeniowe (`propagator.js`) **nie mogą** odwoływać się do DOM ani kontekstu `CanvasRenderingContext2D` (`ctx`). Mają przyjmować dane wejściowe (np. TLE, obiekt `Date`, współrzędne obserwatora) i zwracać czyste struktury danych (liczby, obiekty, tablice współrzędnych).
* Pliki widoków (`js/views/*.js`) odpowiadają **wyłącznie** za rysowanie dostarczonych danych na przekazanym `ctx`.

### B. Poprawne użycie `satellite.js` (Nie zmyślaj metod!)
Korzystaj wyłącznie z udokumentowanych metod biblioteki `satellite.js`:
* `satellite.twoline2satrec(tleLine1, tleLine2)` -> zwraca `satrec`
* `satellite.propagate(satrec, date)` -> zwraca `{ position, velocity }` (w układzie ECI, w km i km/s)
* `satellite.gstime(date)` -> zwraca Greenwich Mean Sidereal Time (GMST)
* `satellite.eciToGeodetic(positionEci, gmst)` -> zwraca `{ longitude, latitude, height }` (kąty w radianach!)
* `satellite.eciToEcf(positionEci, gmst)` -> konwertuje pozycję ECI do ECF (wymagane przed wyliczeniem kątów patrzenia)
* `satellite.ecfToLookAngles(observerGd, positionEcf)` -> zwraca `{ azimuth, elevation, rangeSat }` (w radianach; `observerGd` wymaga `latitude` i `longitude` w radianach oraz `height` w km)
* `satellite.degreesLong(rad)` oraz `satellite.degreesLat(rad)` -> konwersja radianów na stopnie

### C. Specyficzne pułapki do uwzględnienia
1. **Zawijanie południka 180° (Antimeridian wrap):** Przy rysowaniu śladu orbity (*ground track*) na mapie 2D, przeskok długości geograficznej z `+180°` na `-180°` (lub odwrotnie) nie może rysować poziomej linii przez całą szerokość ekranu. Funkcja generująca ślad musi dzielić trasę na osobne segmenty (tablicę tablic punktów) w miejscu przeskoku.
2. **Responsywność Canvasa:** Rozdzielczość wewnętrzna (`canvas.width`, `canvas.height`) musi być synchronizowana z rozmiarem kontenera rodzica (`clientWidth`, `clientHeight`) przy zmianie rozmiaru okna.

## 5. Styl Wizualny (UI / UX)
Wszystkie nowe widoki i elementy interfejsu muszą zachowywać estetykę **retro-terminala NASA / STSplus** zdefiniowaną w `style.css`:
* **Tło główne:** `#050a0e` (`--bg-color`)
* **Tło paneli:** `#0a141d`
* **Siatka i linie pomocnicze:** `#112636` (`--grid-color`)
* **Główny akcent / aktywne elementy:** `#00ff66` (`--accent-green`)
* **Drugi akcent / ostrzeżenia / przyszła orbita:** `#ffb000` (`--accent-amber`)
* **Tekst główny:** `#d0e6f5` (`--text-main`)
* **Font:** `'Courier New', Courier, monospace`

## 6. Roadmapa Funkcjonalności (Kontekst rozwoju)
Podczas implementacji nowych zadań trzymaj się poniższej kolejności i założeń:
1. **Mapa i dane na żywo:** Renderowanie kontynentów z lekkiego pliku GeoJSON w projekcji *Equirectangular* oraz pobieranie aktualnych TLE z API CelesTrak (`https://celestrak.org`).
2. **Ground Track i Footprint:** Ślad orbity (+/- 90 minut z podziałem na segmenty) oraz okrąg zasięgu widoczności satelity z powierzchni Ziemi (elewacja > 0°).
3. **Widoki specjalne:**
   * *Radar Lokalny (Skyplot):* Widok biegunowy nieba (Azymut 0°–360°, Elewacja 0°–90°) dla zadanych współrzędnych obserwatora.
   * *Terminator Dnia i Nocy:* Cieniowanie nocnej półkuli na mapie 2D na podstawie pozycji Słońca dla aktualnego czasu symulacji.
4. **Symulacja czasu i Pass Predictor:** Mnożnik upływu czasu (`1x`, `10x`, `100x`) oraz kalkulator przelotów nad horyzontem obserwatora (Elewacja > 10°) na kolejne 24 godziny.
5. **Widok kuli Ziemskiej 3D:** Trzecia scena oparta na Three.js z obrotem myszą, kontynentami, śladem orbity i znacznikiem satelity.

## 7. Zasady Współpracy z Deweloperem
* Proponuj zmiany małymi krokami — skupiaj się na jednym pliku lub jednej funkcji naraz.
* Zawsze podawaj pełny, gotowy do wklejenia kod zmodyfikowanego fragmentu lub funkcji, bez skrótów typu `// reszta kodu bez zmian`.
* Komentarze w kodzie oraz teksty w interfejsie użytkownika pisz w języku **polskim**.

## 8. Build i uruchamianie Vite

* `npm install` — instaluje zależności z manifestu `package.json`.
* `npm run dev` — uruchamia lokalny serwer deweloperski Vite.
* `npm run build` — tworzy statyczny build w katalogu `dist/`.
* `npm run preview` — podgląda zbudowaną aplikację.
* Nie dodawaj wersjonowanych zależności CDN bez konieczności; używane biblioteki powinny pochodzić z npm.
