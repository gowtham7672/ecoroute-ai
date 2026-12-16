# EcoRoute AI

AI-powered smart waste management and municipal intelligence platform

Phase 1 provides a public roadmap, responsive UI components, a dashboard shell and real development health checks. Authentication, operational dashboards, schema tables and AI features remain planned. No hardware is required.

[Architecture](docs/ARCHITECTURE.md) · [12-phase roadmap](docs/ROADMAP.md)

## Stack

- frontend uses React 19 with JavaScript, Vite 7, Tailwind CSS 4 via its Vite plugin, React Router, Axios, Lucide, Inter, React Hot Toast, Recharts and React Leaflet.
- backend uses Node.js ES modules, Express 5, mysql2, Zod, Axios, dotenv, CORS, Helmet, Morgan and nodemon.
- ai-service uses FastAPI, Uvicorn, Pydantic, pydantic-settings, python-dotenv, HTTPX and pytest.
- React calls Express. Only Express contacts MySQL and FastAPI.

## Local setup

Tested with Node 24.11.0, npm 11.6.1 and Python 3.14.6. Install MySQL and its command-line client for the database check. Run these commands once from the repository root. Keep existing local configuration if present.

```bash
cp -n frontend/.env.example frontend/.env
cp -n backend/.env.example backend/.env
cp -n ai-service/.env.example ai-service/.env
npm ci --prefix frontend
npm ci --prefix backend
python3 -m venv ai-service/.venv
ai-service/.venv/bin/python -m pip install -r ai-service/requirements.txt
mysql -u root -p < database/init.sql
```

Use a MySQL account with database creation rights for initialization. Set DB_USER and DB_PASSWORD in backend/.env to a local account with access to ecoroute_ai. Adjust DB_HOST and DB_PORT if needed. The example blank password is a placeholder. The apps can start without working database credentials, but the database probe will return 503.

Keep the default URLs for local use. FRONTEND_URL must match the browser origin. VITE_API_BASE_URL points to Express and includes /api. All VITE_ variables are public. AI_SERVICE_URL and AI_SERVICE_TIMEOUT_MS belong only in the backend. Restart after changing environment files.

## Start three terminals from the repository root

```bash
cd ai-service
.venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

```bash
cd backend
npm run dev
```

```bash
cd frontend
npm run dev
```

Open [EcoRoute AI](http://localhost:5173), [development status](http://localhost:5173/system-status) or [Swagger](http://127.0.0.1:8000/docs). Use Retry after fixing a disconnected service.

## Verification

```bash
npm test --prefix backend
(cd ai-service && .venv/bin/python -m pytest -q)
npm run build --prefix frontend
curl -i http://localhost:5000/api/health
curl -i http://localhost:5000/api/health/database
curl -i http://localhost:5000/api/health/ai
curl -i http://127.0.0.1:8000/health
```

The backend tests mock database outcomes. Use the live database probe to verify credentials. For production use NODE_ENV=production and npm start in backend. Serve frontend/dist with an SPA fallback to index.html. The development status route is excluded from the production build.
