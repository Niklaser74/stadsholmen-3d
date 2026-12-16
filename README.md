# Stadsholmen 3D – Operation Järnkorpen

Raycaster-FPS i Gamla stan i Stockholm, i klassisk stil. En polisinsatsstyrka slår ut den påhittade terrorcellen Järnkorpen på tre banor: Stortorget, Källarvalven och Slottsbacken.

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

## Banvalidering

```
node tools/check-levels.js
```
