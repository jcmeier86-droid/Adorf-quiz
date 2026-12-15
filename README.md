# Das Adorf-Quiz (Handy-Version)

Pubquiz zur Dorfgeschichte von Adorf im Kahoot-Stil. Jeder spielt auf dem eigenen Handy gegen jeden, am Ende wird genau ein König gekrönt.
Fragen und Bilder stammen aus der Ortschronik (`src/data/fragen.json`, `src/assets`).

## Ausprobieren
`npm install && npm run dev`. Ohne Datenbank startet der **Übungsmodus**: ein Gerät, drei Computer-Mitspieler (Anna, Bernd, Carl).

## Mit allen Handys spielen (Echtzeit)
1. Supabase-Projekt anlegen (Lovable Cloud oder supabase.com).
2. `supabase/migrations/20261215000000_adorf_quiz.sql` im SQL-Editor ausführen.
3. `VITE_SUPABASE_URL` und `VITE_SUPABASE_PUBLISHABLE_KEY` setzen (siehe `.env.example`).
4. Spielleiter startet ein Spiel und nennt den 4-stelligen Code, die anderen treten damit bei.

## Wie es läuft
Räume, Spieler und Antworten liegen in Supabase. Schreiben geht nur über die SQL-Funktionen `create_room`, `join_room`, `host_set`, `submit_answer`, `apply_scores`.
Der Spielleiter-Browser wertet jede Frage aus (Punkte, Schnelligkeitsbonus +1 im ersten Drittel der Zeit). Antworten der laufenden Frage sind für andere unsichtbar, bis aufgelöst wird.
Spielleiter-Tab muss offen bleiben. Die richtigen Antworten stehen im App-Code, für ein Vereinsspiel ist das bewusst so gewählt.

## Bei Lovable veröffentlichen
Lovable kann kein bestehendes Repo verbinden. Weg: Repo als ZIP laden (Code, Download ZIP), bei Lovable „Upload code“, Cloud einschalten, SQL-Skript ausführen.
