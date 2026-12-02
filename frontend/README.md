# DSSE Frontend — Quick Start

## Stack
- **Vite + React 18 + TypeScript**
- **Leaflet** (CartoDB Dark Matter tiles — no token needed)
- **Framer motion** (micro-animations)
- Custom SVG score rings, SHAP waterfall chart

## Color System
| Variable         | Hex       | Use                     |
|------------------|-----------|-------------------------|
| `--ev-primary`   | `#00d4ff` | EV scores, EV markers   |
| `--petrol-primary`| `#ff7b2b`| Petrol scores           |
| `--viable-green` | `#22d3a5` | BOTH_VIABLE quadrant    |
| `--poor-red`     | `#ef4444` | POOR_BOTH, negative SHAP|
| `--bg-deep`      | `#080b10` | Map background          |

## Start

```powershell
# Terminal 1 — Backend (from project root c:\Users\Harsh Gupta\5_EDI)
python -m uvicorn src.api.main:app --port 8000 --reload

# Terminal 2 — Frontend (new terminal, PowerShell)
cd "c:\Users\Harsh Gupta\5_EDI\frontend"; npm run dev
# → open http://localhost:5173
```

The Vite dev server proxies `/api/*` → `http://localhost:8000`.

## Features
- **Score mode**: Click any point on Pune map → instant dual score (petrol + EV) with animated rings, SHAP explanation, feature table
- **Compare mode**: Pin two locations → side-by-side score comparison with winner badge
- **Research mode**: SFDS panel with divergence score, archetype classification, feature weight vector comparison
- **H3 Heatmap overlay**: 896 hexagons pre-scored, toggleable, colored by quadrant
- **SHAP waterfall**: Top-N features, positive/negative coloring, animated bars

## Production build
```bash
cd frontend
npm run build      # output → frontend/dist/
```

Serve `frontend/dist/` from FastAPI with `StaticFiles` or deploy to Vercel/Netlify.
