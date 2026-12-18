# Stadsholmen 3D – Sista tåget norrut

Raycaster-FPS i klassisk stil. En smitta bryter ut i Stockholm en snöig decembernatt, och du tar dig som polis från Gamla stan via Stockholm C, Gävle och Sandviken till Robertsholm utanför Hofors, därifrån med räddningståget till Falun och ner i Falu gruva, och till sist via Borlänge med nattåget mot Östersund. Tretton banor: Stortorget, Källarvalven, Slottsbacken, Stockholm C, där nattåget går på klockslaget, med eller utan dig, Gävle C, i snöstorm, Sandviken, där stormen fortsätter, Regionaltåget, Robertsholm, Dubbeldäckaren, där trappor leder mellan vagnarnas två våningar, Falun, kring Stora Torget, Falu gruva, med stegar mellan gruvans nivåer, Borlänge och Nattåget, med sovvagnar, restaurangvagn och lok. Sandviken, Robertsholm, Falun, Borlänge och staden kring Gävle C är byggda ur OpenStreetMap. De smittade går fram och slår, utom spottarna, som håller sig på avstånd och spottar galla som går att kliva undan. Skott lockar fler. På tågbanorna rullar landskapet förbi i fönstren, tåget går genom tunnlar och stannar på vägen vid en station där fler smittade kliver på. Spelet sparar vid varje ny bana, och Fortsätt på titelskärmen tar dig tillbaka dit. `?bana=N` i adressen startar på bana N.

All grafik, musik och ljud genereras procedurellt i webbläsaren. Spelet har inga beroenden och kräver ingen build.

**Spela direkt i webbläsaren: https://snails.se/stadsholmen-3d/**

## Kör lokalt

```
python -m http.server 8743 --bind 127.0.0.1
```

Öppna sedan http://127.0.0.1:8743.

## Kontroller

| Tangent | Funktion |
| --- | --- |
| ↑ ↓ / W S | Gå framåt / bakåt |
| ← → | Vrid |
| A D eller Alt + ← → | Sidsteg |
| F / vänster musknapp / Ctrl | Skjut |
| Mellanslag / E | Öppna dörr, skjut lönnvägg, dra spaken |
| Shift | Spring |
| 1–4 / mushjul | Byt vapen |
| Tab | Karta |
| Klicka i spelet | Musstyrning (Esc släpper) |
| M | Musik av/på |
| Esc / P | Paus |

## Publicering

Skripten i `index.html` har en versionsparameter (`?v=`). Den gör att webbläsare inte blandar gamla och nya filer ur cachen efter en publicering. Kör det här före commit när något i `js/` har ändrats:

```
node tools/bump-version.js
```

## Banvalidering

```
node tools/check-levels.js            # alla banor i js/levels.js
node tools/check-levels.js bana.json  # en enskild bana
```

## Banor ur riktig kartdata

`tools/osm-to-level.js` bygger en bana ur OpenStreetMap. Skriptet hämtar byggnader, vägar, järnväg, vatten och markanvändning via Overpass API och rastrerar dem till ett rutnät (2–4 m per ruta, högst 48×48). Banan skrivs ut som rektangel- och punktoperationer för `LEVELS`. Skriptet placerar start, dörrar, ett låst inre rum med utgångsspaken, röda nyckelkortet, ett lönnrum, fiender, föremål, lyktor och granar. Det provar nya slumpfrön tills banan klarar `check-levels.js`.

```
node tools/osm-to-level.js --center 60.57102,16.27043 --cell 4 --size 48 --ms --min-house 16 \
  --name Robertsholm --title "Uppdrag 4" --cache tools/osm/robertsholm.json --preview --js
```

Rådatan cachas i `--cache`-filen, med multipolygonerna hopsatta och klippta mot utsnittet, så banan går att bygga om utan nätverk. `--refresh` hämtar på nytt. OSM saknar ofta villor. Med `--ms` hämtas också Microsofts maskinritade huskonturer (Global ML Building Footprints, ODbL) för samma område, och OSM-husen går före. Motorn har bara raka väggar, så hus under 1 500 m² rätas upp till axelparallella rektanglar. `--min-house` förstorar små villor så att det får plats ett rum innanför väggarna. `--wood` styr hur stor andel av villorna som slumpas till trähus, faluröda (`V`) eller gula (`E`); standard är hälften, och resten blir stenhus. `--storeys` sätter antalet våningar mot gatan; standard är 2, medan Gamla stan-banorna har 3. `--review FIL` skriver en granskningslista över husen: en karta med numrerade hus, närmaste gata, länkar till OpenStreetMap och Mapillary, och en kolumn där materialet fylls i för hand (röd, gul eller sten). `--materials FIL` läser den ifyllda listan, och de husen får sitt riktiga material i stället för slumpen. Fyll bara i det du själv har sett, aldrig något ur Google Street View, eftersom Googles villkor förbjuder att man tar fram data ur deras bilder. Finns inga hus alls hittar skriptet på villor längs bostadsgatorna (`--synth auto|on|off`). Med Microsofts data läggs bara ett större påhittat hus till, och bara om inget riktigt hus går att dela till spakrum. Banorna Robertsholm och Falun är genererade så och sedan handjusterade; handjusteringen ligger sist i respektive `ops`.

Använd OpenStreetMap, inte Google Maps. Googles villkor förbjuder att man härleder eget innehåll ur deras kartor, medan OSM:s licens (ODbL) tillåter det mot attribution. Kartdata © OpenStreetMap-bidragsgivare, https://www.openstreetmap.org/copyright. Husdata i Robertsholm: Microsoft Global ML Building Footprints, ODbL.
