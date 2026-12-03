# PROJECT_CONTEXT — Deadlock Team Draft

## Przegląd projektu
**Deadlock Team Draft** (`kubururu/deadlock-draft`) to statyczna aplikacja webowa (HTML + CSS + czysty JavaScript, bez bundlera i bez backendu własnego) wspierająca organizację meczów/mixów w grze **Deadlock**, zapisująca statystyki w **Firebase Firestore** i oferująca mini-gry w kasynie.

## Struktura repozytorium
- `index.html` — główna strona aplikacji (pasek boczny, strefa draftu dla `Hidden King`, `Archmother` i `Spectator` oraz 6 modali: `modal-admin`, `modal-stats`, `modal-add`, `modal-captains`, `modal-coinflip`, `modal-casino`). Ładuje `style.css?v=3`, `script.js?v=3` oraz Firebase SDK `10.8.1` (`firebase-app-compat.js`, `firebase-firestore-compat.js`).
- `script.js` — cała logika aplikacji (stan w `localStorage`, drag & drop myszą i dotykiem, losowanie kapitanów, rzut monetą, kasyno, statystyki z Firestore, panel admina).
- `style.css` — style interfejsu, modali, list wyboru w panelu admina, tabel statystyk oraz animacji.
- `ikony/` — 44 ikony postaci (`.png`) wyświetlane w statystykach postaci.
- Zasoby multimedialne w katalogu głównym:
  - tła i grafiki draftu: `bg_hidden_king.jpg`, `bg_archmother.jpg`, `bg_spectator.jpg`, `title_hidden_king.png`, `title_archmother.png`, `icon.ico`
  - grafiki coin flipa i kasyna: `orzel.png`, `reszka.png`, `kant.png`, `roulette_king.png`, `roulette_arch.png`, `roulette_shop.png`, `slot_soul.png`, `slot_trooper.png`, `slot_urn.png`, `slot_box.png`, `slot_midboss.png`, `slot_rejuv.png`, `slot_seven.png`
  - wideo trybu zen/brainrot: `subway_surfers.mp4`, `gta5.mp4`, `satisfying.mp4`, `minecraft.mp4`
- `.agent/rules/git-sync.md` — reguła nakazująca wykonanie `git pull` przed jakąkolwiek edycją plików.
- `.agent/workflows/fajrant.md` — workflow aktualizujący `PROJECT_CONTEXT.md` i wypychający zmiany na GitHuba.
- `.gitignore` — ignoruje plik `.DS_Store`.

## Aktualny stan funkcjonalny
- **Draft drużyn (`#drop-hk`, `#drop-am`, `#drop-spec`)**: dodawanie i usuwanie zawodników, import/eksport listy ze schowka (oddzielonej przecinkami), przeciąganie tokenów (desktop oraz obsługa dotyku przez `initTouchDrag`), reset planszy (`resetDraft`), persystencja w `localStorage` (`draft_players`, `draft_counter`, `draft_souls`, `draft_nickname`).
- **Kapitanowie i Coin Flip**: losowanie 2 kapitanów (`drawCaptains`) i reroll pojedynczego kapitana (`rerollPlayer`); animowany rzut monetą (`flipCoin`) z 1% szansą na wynik `KANT` (`Alt + klik` na przycisk coin flipa resetuje nick kasyna).
- **Statystyki (`modal-stats`)**: odczyt z kolekcji Firestore `globalne/stats`, `gracze` i `postacie`; zakładki `Gracze` i `Postacie` z sortowaniem po kolumnach.
- **Panel Admina (`modal-admin`)**: autoryzacja hasłem z dokumentu `globalne/config` (`admin_password`), wyszukiwalne listy toggle (`admin-toggle-list`) do wyboru 6 zwycięzców, 6 przegranych, po 6 postaci, banów, MVP i do 2 Key Playerów, opcja dodania nowego gracza do listy oraz atomowy zapis do Firestore przez `db.batch()`.
- **Kasyno (`modal-casino`)**: wirtualny portfel dusz (domyślnie `1000`, `buyIn()` przy braku środków) z trzema grami: **Sloty**, **Ruletka** (Hidden King x2, Archmother x2, Sklepikarz x14) oraz **Blackjack**.
- **Tryb Zen (`toggleBrainrot`)**: przełączanie widoczności filmów w tle poprzez klasę `brainrot-mode`.

## Ostatnie zmiany
- **2026-12-03**: Usunięto testowy komentarz `<!-- Test push -->` z pierwszej linii pliku `index.html`.
- **2026-12-03 (`2674b8c`)**: Dodano komentarz testowy `<!-- Test push -->` na górze pliku `index.html`.
- **2026-12-03 (`5f2bcf6`)**: Utworzono plik `.gitignore` z wpisem `.DS_Store`.
- **2026-12-03 (`68cf64f`)**: Dodano konfigurację agenta (`.agent/rules/git-sync.md`, `.agent/workflows/fajrant.md`) oraz utworzono `PROJECT_CONTEXT.md`.
- **2026-11-30 (`2733ac1`)**: Dodano wersjonowanie zasobów (`style.css?v=3`, `script.js?v=3`) i skorygowano wysokość listy `#admin-bans` w `index.html`.
- **2026-11-30 (`7a8c4f6`)**: Przebudowano wybór graczy/postaci/banów/Key Playerów w panelu admina z `<select multiple>` na klikalne listy `.admin-toggle-list` z polami wyszukiwania (`.admin-search-input`) oraz dodano automatyczne czyszczenie formularza przy zamknięciu modala (`resetAdminForm()`).
- **2026-11-20 (`2bb8919`)**: Wydzielono style i skrypty z `index.html` do osobnych plików `style.css` i `script.js`.
