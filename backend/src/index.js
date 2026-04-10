require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { initializeSchema, closeDriver } = require('./db');
const servicesRouter = require('./routes/services');

const app = express();
const PORT = process.env.PORT || 3001;

// ─── MIDDLEWARE ───────────────────────────────────────────────────────────────
const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:4173',
  ...(process.env.FRONTEND_URL ? [process.env.FRONTEND_URL] : []),
];

app.use(cors({
  origin: (origin, cb) => {
    // Allow requests with no origin (curl, Postman, Railway health checks)
    if (!origin) return cb(null, true);
    // Allow any Vercel preview/production URL for this project
    if (
      allowedOrigins.includes(origin) ||
      /\.vercel\.app$/.test(origin)
    ) return cb(null, true);
    cb(new Error(`CORS blocked: ${origin}`));
  },
  credentials: true,
}));
app.use(express.json());

// ─── REQUEST LOGGING ──────────────────────────────────────────────────────────
app.use((req, _res, next) => {
  console.log(`${new Date().toISOString()} ${req.method} ${req.path}`);
  next();
});

// ─── ROUTES ───────────────────────────────────────────────────────────────────
app.use('/api/services', servicesRouter);

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ─── ERROR HANDLER ────────────────────────────────────────────────────────────
app.use((err, _req, res, _next) => {
  console.error(err.stack);
  res.status(500).json({ success: false, error: 'Internal server error' });
});

// ─── BOOT ─────────────────────────────────────────────────────────────────────
const start = async () => {
  try {
    await initializeSchema();
    app.listen(PORT, '0.0.0.0',() => {
      console.log(`🚀 Server running on http://localhost:${PORT}`);
      console.log(`📊 Neo4j: ${process.env.NEO4J_URI || 'bolt://localhost:7687'}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  }
};

process.on('SIGINT', async () => {
  await closeDriver();
  process.exit(0);
});

start();
