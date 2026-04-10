# ServiceGraph — Microservice Dependency Analyzer

Interactive graph visualizer for mapping microservice dependencies, built with React, D3, Express, and Neo4j.

---

## 🚀 Deployment (get a shareable link)

The stack deploys as two separate services:

| Service | Platform | Cost |
|---|---|---|
| Frontend (React) | **Vercel** | Free |
| Backend (Express) | **Railway** | Free tier |
| Database (Neo4j) | **Neo4j Aura** | Free (1 instance) |

### Step 1 — Neo4j Aura (free cloud database)

1. Go to [console.neo4j.io](https://console.neo4j.io) → **New Instance → AuraDB Free**
2. Save the generated credentials (URI, username, password) — you only see the password once
3. Wait ~2 min for provisioning

### Step 2 — Deploy Backend to Railway

1. Push the `backend/` folder to a GitHub repo (or the whole monorepo)
2. Go to [railway.app](https://railway.app) → New Project → Deploy from GitHub
3. Select the repo. If monorepo, set **Root Directory** to `backend`
4. In Railway → **Variables**, add:
   ```
   NEO4J_URI        = neo4j+s://xxxxxxxx.databases.neo4j.io
   NEO4J_USERNAME   = neo4j
   NEO4J_PASSWORD   = your_aura_password
   PORT             = 3001
   ```
5. Deploy. Copy the Railway public URL (e.g. `https://your-app.railway.app`)

### Step 3 — Deploy Frontend to Vercel

1. Push `frontend/` to GitHub (same or different repo)
2. Go to [vercel.com](https://vercel.com) → New Project → Import repo
3. If monorepo, set **Root Directory** to `frontend`
4. In Vercel → **Environment Variables**, add:
   ```
   VITE_API_URL = https://your-app.railway.app
   ```
5. Deploy. You'll get a URL like `https://your-app.vercel.app` — **share this with your teacher**

### Step 4 — Seed demo data

After deployment, open your Vercel URL and click **⚡ Load Demo** to populate the graph with 12 sample services.

---

## 💻 Local Development

### Prerequisites
- Node.js 18+
- Neo4j running locally or Neo4j Aura credentials

```bash
# Option A — Neo4j via Docker
docker run -p 7474:7474 -p 7687:7687 -e NEO4J_AUTH=neo4j/password neo4j:5

# Option B — Neo4j Desktop: download from neo4j.com/download
```

```bash
# Backend
cd backend
npm install
cp .env.example .env    # fill in Neo4j credentials
npm run dev             # → http://localhost:3001

# Frontend (new terminal)
cd frontend
npm install
npm run dev             # → http://localhost:5173
```

---

## 🖼 Replacing the Logo

The placeholder logo is at `frontend/public/logo.svg`.

Replace it with your own image:
```
frontend/public/logo.png   (or .svg, .jpg)
```

Then update the `<img>` tag in `frontend/src/App.jsx`:
```jsx
// find this line and change the src
<img src="/logo.svg" alt="ServiceGraph logo" ... />
// →
<img src="/logo.png" alt="ServiceGraph logo" ... />
```

---

## Features

- **Force Graph** — Drag, zoom, pan — interactive D3 physics simulation
- **Inspector** — Click any node to see full dependency tree, metadata, add/remove connections
- **Add/Remove Deps** — Set type (sync/async), protocol (HTTP/gRPC/Kafka/Redis/SQL), latency, criticality
- **Circular Detection** — Neo4j Cypher traversal detects dependency cycles
- **Critical Paths** — Longest dependency chains from any service
- **Analysis Dashboard** — Stats by team, protocol, critical edges
- **Full CRUD** — Create, update, delete services from the UI
- **Demo Seed** — One-click: 12 services, 18 connections

---

## Project Structure

```
microservice-analyzer/
├── backend/
│   ├── railway.toml              Railway deploy config
│   ├── .env.example              Environment variable template
│   └── src/
│       ├── index.js              Express server + CORS
│       ├── db.js                 Neo4j driver and schema init
│       └── routes/services.js   All REST endpoints
└── frontend/
    ├── vercel.json               Vercel deploy config
    ├── public/
    │   └── logo.svg              Replace with your logo
    └── src/
        ├── App.jsx               Root layout + state
        ├── utils/api.js          API client (reads VITE_API_URL)
        └── components/
            ├── GraphCanvas.jsx   D3 force-directed graph
            ├── ServiceDetail.jsx Node inspector + dep editor
            ├── AnalysisPanel.jsx Stats + circular dep detection
            └── ServiceModal.jsx  Create/edit service form
```

---

## API Reference

| Method | Endpoint | Description |
|---|---|---|
| GET | /api/health | Health check |
| GET | /api/services/graph | Nodes + edges for visualization |
| GET | /api/services | List all services |
| POST | /api/services | Create service |
| PUT | /api/services/:id | Update service |
| DELETE | /api/services/:id | Delete service |
| POST | /api/services/:id/dependencies | Add dependency |
| DELETE | /api/services/:id/dependencies/:targetId | Remove dependency |
| GET | /api/services/:id/critical-path | Longest dep chain |
| GET | /api/services/analyze/circular | Detect cycles |
| POST | /api/services/seed/demo | Load demo dataset |
