# web/

Vite + React + TypeScript. Plán: `docs/plan/frontend.md`, tvary dat: `docs/plan/00-kontrakt.md`.

```sh
npm install
VITE_MOCK=1 npm run dev     # proti mocku v src/mock/
npm run dev                 # proti serveru na :8787 (proxy /api, /i, /og)
API_TARGET=http://localhost:8821 npm run dev   # proti serveru na jiném portu
npm run build
```

Proměnné v `web/.env.local` (necommitovat):

- `VITE_MOCK=1` – data z `src/mock/*.json`
- `VITE_MAPBOX_TOKEN=…` – veřejný Mapbox token omezený na doménu

Produkce: `npm run build` (bez `VITE_MOCK`) a server obsluhuje `web/dist` (`WEB_DIST`).
