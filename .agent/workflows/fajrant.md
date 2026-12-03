---
description: Aktualizuje PROJECT_CONTEXT.md o obecny stan projektu i ostatnie zmiany, a następnie zatwierdza i wypycha zmiany na GitHuba.
---

# Fajrant — podsumowanie i push na GitHuba

1. Sprawdź aktualny status i ostatnie zmiany w repozytorium (np. `git status`, `git diff`, `git log -n 5 --stat`).
2. Zaktualizuj plik `PROJECT_CONTEXT.md` w katalogu głównym repozytorium (utwórz go, jeśli nie istnieje) o krótki opis aktualnego stanu projektu oraz ostatnich zmian.
3. Uruchom w terminalu:
   - `git add .`
   - `git commit -m "update"`
   - `git push`
4. Jeśli którekolwiek polecenie zwróci błąd lub wykryjesz konflikt, zatrzymaj się i poinformuj użytkownika.
