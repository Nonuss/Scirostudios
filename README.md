# Sciro Studios

Website des Spielestudios Sciro Studios, online unter https://scirostudios.com.

```bash
npm install
npm run dev      # lokal auf http://localhost:5173
npm run build    # fertige Seite in dist/
```

Jeder Push auf `main` baut die Seite über GitHub Actions und veröffentlicht sie auf GitHub Pages (`.github/workflows/deploy.yml`).

| Datei | Inhalt |
|---|---|
| `index.html`, `src/main.js`, `src/style.css` | Startseite |
| `src/terrain.js` | Gebirge in Three.js: Licht folgt der Maus, Klick baut einen neuen Berg |
| `src/ridge.js` | Gratlinien für Kanten, Masken und Silhouetten |
| `src/ui.js` | Knöpfe mit Füllung aus der Mausrichtung, Linklinien, Zeiger |
| `impressum.html`, `404.html`, `src/neben.js` | Unterseiten |
| `public/media` | Spielszenen aus Gipfelsturm, Ersatzbild ohne WebGL |

Ein neues Spiel kommt als weiterer Abschnitt nach der Gipfelsturm-Bühne dazu, mit Link und eigenem Clip in `public/media`.
