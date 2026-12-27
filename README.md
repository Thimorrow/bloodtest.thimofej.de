# bloodtest.thimofej.de

Landingpage für [Bloodtest](https://github.com/Thimorrow/bloodtest). Statische Dateien, kein Build.

- `blood.js`: 1000 Blutzellen (WebGL2). Zelle n ist der Test `twice(n)`
- `cells.js`, `reports.js`, `bench.js`: erzeugt, nicht von Hand ändern

```sh
python3 -m http.server 8126                                        # ansehen
uv run --with numpy,scipy,pillow tools/cells.py FONT.ttf > cells.js # Zellen in die Buchstaben setzen
node tools/record.mjs PFAD/ZU/bloodtest > reports.js                # echte Testberichte aufnehmen
python3 tools/bench.py ~/Projekte/bloodtest/build > bench.js        # Rohdaten der Messungen übernehmen
vercel deploy --prod                                                # veröffentlichen
```

`reports.js` stammt aus dem npm-Paket `bloodtest@0.1.0-alpha.0`. `bench.js` stammt aus Messungen vom 26.12.2026 auf einem Apple M5.

Schriften: Schibsted Grotesk und Geist Mono, beide unter der OFL (Lizenzen in `fonts/`).
