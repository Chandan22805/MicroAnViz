const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getSession } = require('../db');

const router = express.Router();

// ─── GET ALL SERVICES ────────────────────────────────────────────────────────
router.get('/', async (req, res) => {
  const session = getSession();
  try {
    const result = await session.run(`
      MATCH (s:Service)
      OPTIONAL MATCH (s)-[r:DEPENDS_ON]->(t:Service)
      RETURN s, collect({ target: t.id, type: r.type, latency: r.latency, protocol: r.protocol }) AS dependencies
    `);

    const services = result.records.map(record => {
      const s = record.get('s').properties;
      const deps = record.get('dependencies')
        .filter(d => d.target !== null)
        .map(d => ({ targetId: d.target, type: d.type, latency: d.latency, protocol: d.protocol }));
      return { ...s, dependencies: deps };
    });

    res.json({ success: true, data: services });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  } finally {
    await session.close();
  }
});

// ─── GET GRAPH (nodes + edges for viz) ───────────────────────────────────────
router.get('/graph', async (req, res) => {
  const session = getSession();
  try {
    const nodeResult = await session.run(`MATCH (s:Service) RETURN s`);
    const edgeResult = await session.run(`
      MATCH (a:Service)-[r:DEPENDS_ON]->(b:Service)
      RETURN a.id AS source, b.id AS target, r.type AS type, r.latency AS latency, r.protocol AS protocol, r.criticality AS criticality
    `);

    const nodes = nodeResult.records.map(r => ({ ...r.get('s').properties }));
    const edges = edgeResult.records.map(r => ({
      source: r.get('source'),
      target: r.get('target'),
      type: r.get('type') || 'sync',
      latency: r.get('latency'),
      protocol: r.get('protocol') || 'HTTP',
      criticality: r.get('criticality') || 'medium',
    }));

    res.json({ success: true, data: { nodes, edges } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  } finally {
    await session.close();
  }
});

// ─── GET SINGLE SERVICE ───────────────────────────────────────────────────────
router.get('/:id', async (req, res) => {
  const session = getSession();
  try {
    const result = await session.run(
      `MATCH (s:Service {id: $id})
       OPTIONAL MATCH (s)-[r:DEPENDS_ON]->(t:Service)
       OPTIONAL MATCH (u:Service)-[ri:DEPENDS_ON]->(s)
       RETURN s,
         collect(DISTINCT { target: t.id, targetName: t.name, type: r.type, protocol: r.protocol, latency: r.latency }) AS outgoing,
         collect(DISTINCT { source: u.id, sourceName: u.name, type: ri.type, protocol: ri.protocol, latency: ri.latency }) AS incoming`,
      { id: req.params.id }
    );

    if (!result.records.length) return res.status(404).json({ success: false, error: 'Service not found' });

    const record = result.records[0];
    const service = record.get('s').properties;
    service.outgoing = record.get('outgoing').filter(d => d.target !== null);
    service.incoming = record.get('incoming').filter(d => d.source !== null);

    res.json({ success: true, data: service });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  } finally {
    await session.close();
  }
});

// ─── CREATE SERVICE ───────────────────────────────────────────────────────────
router.post('/', async (req, res) => {
  const session = getSession();
  try {
    const { name, type = 'service', team, language, version = '1.0.0', description = '', status = 'healthy', port } = req.body;
    if (!name) return res.status(400).json({ success: false, error: 'name is required' });

    const id = uuidv4();
    const result = await session.run(
      `CREATE (s:Service {
         id: $id, name: $name, type: $type, team: $team,
         language: $language, version: $version, description: $description,
         status: $status, port: $port, createdAt: datetime()
       }) RETURN s`,
      { id, name, type, team: team || '', language: language || '', version, description, status, port: port || '' }
    );

    res.status(201).json({ success: true, data: result.records[0].get('s').properties });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  } finally {
    await session.close();
  }
});

// ─── UPDATE SERVICE ───────────────────────────────────────────────────────────
router.put('/:id', async (req, res) => {
  const session = getSession();
  try {
    const { name, type, team, language, version, description, status, port } = req.body;
    const result = await session.run(
      `MATCH (s:Service {id: $id})
       SET s += {name: $name, type: $type, team: $team, language: $language,
                 version: $version, description: $description, status: $status, port: $port, updatedAt: datetime()}
       RETURN s`,
      { id: req.params.id, name, type, team, language, version, description, status, port }
    );

    if (!result.records.length) return res.status(404).json({ success: false, error: 'Service not found' });
    res.json({ success: true, data: result.records[0].get('s').properties });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  } finally {
    await session.close();
  }
});

// ─── DELETE SERVICE ───────────────────────────────────────────────────────────
router.delete('/:id', async (req, res) => {
  const session = getSession();
  try {
    await session.run(
      `MATCH (s:Service {id: $id}) DETACH DELETE s`,
      { id: req.params.id }
    );
    res.json({ success: true, message: 'Service deleted' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  } finally {
    await session.close();
  }
});

// ─── ADD DEPENDENCY ───────────────────────────────────────────────────────────
router.post('/:id/dependencies', async (req, res) => {
  const session = getSession();
  try {
    const { targetId, type = 'sync', protocol = 'HTTP', latency, criticality = 'medium' } = req.body;
    if (!targetId) return res.status(400).json({ success: false, error: 'targetId is required' });

    await session.run(
      `MATCH (a:Service {id: $sourceId}), (b:Service {id: $targetId})
       MERGE (a)-[r:DEPENDS_ON {type: $type}]->(b)
       SET r.protocol = $protocol, r.latency = $latency, r.criticality = $criticality
       RETURN r`,
      { sourceId: req.params.id, targetId, type, protocol, latency: latency || '', criticality }
    );

    res.json({ success: true, message: 'Dependency created' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  } finally {
    await session.close();
  }
});

// ─── DELETE DEPENDENCY ────────────────────────────────────────────────────────
router.delete('/:id/dependencies/:targetId', async (req, res) => {
  const session = getSession();
  try {
    await session.run(
      `MATCH (a:Service {id: $sourceId})-[r:DEPENDS_ON]->(b:Service {id: $targetId}) DELETE r`,
      { sourceId: req.params.id, targetId: req.params.targetId }
    );
    res.json({ success: true, message: 'Dependency removed' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  } finally {
    await session.close();
  }
});

// ─── ANALYZE: CRITICAL PATH ───────────────────────────────────────────────────
router.get('/:id/critical-path', async (req, res) => {
  const session = getSession();
  try {
    const result = await session.run(
      `MATCH path = (s:Service {id: $id})-[:DEPENDS_ON*]->(t:Service)
       WHERE NOT (t)-[:DEPENDS_ON]->()
       RETURN [n IN nodes(path) | n.name] AS path, length(path) AS depth
       ORDER BY depth DESC LIMIT 10`,
      { id: req.params.id }
    );

    const paths = result.records.map(r => ({
      path: r.get('path'),
      depth: r.get('depth').toNumber(),
    }));

    res.json({ success: true, data: paths });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  } finally {
    await session.close();
  }
});

// ─── ANALYZE: CIRCULAR DEPS ───────────────────────────────────────────────────
router.get('/analyze/circular', async (req, res) => {
  const session = getSession();
  try {
    const result = await session.run(`
      MATCH path = (s:Service)-[:DEPENDS_ON*2..]->(s)
      RETURN [n IN nodes(path) | n.name] AS cycle
      LIMIT 20
    `);

    const cycles = result.records.map(r => r.get('cycle'));
    res.json({ success: true, data: { cycles, count: cycles.length } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  } finally {
    await session.close();
  }
});

// ─── SEED DEMO DATA ───────────────────────────────────────────────────────────
router.post('/seed/demo', async (req, res) => {
  const session = getSession();
  try {
    await session.run(`MATCH (n:Service) DETACH DELETE n`);

    await session.run(`
      CREATE (api:Service {id: 'svc-api-gateway', name: 'API Gateway', type: 'gateway', team: 'Platform', language: 'Node.js', version: '2.1.0', status: 'healthy', description: 'Central entry point for all client requests', port: '3000', createdAt: datetime()})
      CREATE (auth:Service {id: 'svc-auth', name: 'Auth Service', type: 'service', team: 'Identity', language: 'Go', version: '1.4.2', status: 'healthy', description: 'Handles authentication and authorization', port: '3001', createdAt: datetime()})
      CREATE (user:Service {id: 'svc-user', name: 'User Service', type: 'service', team: 'Core', language: 'Python', version: '3.0.1', status: 'healthy', description: 'User profile management', port: '3002', createdAt: datetime()})
      CREATE (order:Service {id: 'svc-order', name: 'Order Service', type: 'service', team: 'Commerce', language: 'Java', version: '1.8.0', status: 'degraded', description: 'Order processing and management', port: '3003', createdAt: datetime()})
      CREATE (payment:Service {id: 'svc-payment', name: 'Payment Service', type: 'service', team: 'Commerce', language: 'Node.js', version: '2.0.5', status: 'healthy', description: 'Payment processing via Stripe', port: '3004', createdAt: datetime()})
      CREATE (notify:Service {id: 'svc-notify', name: 'Notification Service', type: 'service', team: 'Platform', language: 'Python', version: '1.1.0', status: 'healthy', description: 'Email/SMS/push notifications', port: '3005', createdAt: datetime()})
      CREATE (inventory:Service {id: 'svc-inventory', name: 'Inventory Service', type: 'service', team: 'Commerce', language: 'Rust', version: '0.9.1', status: 'healthy', description: 'Product inventory tracking', port: '3006', createdAt: datetime()})
      CREATE (search:Service {id: 'svc-search', name: 'Search Service', type: 'service', team: 'Discovery', language: 'Python', version: '1.3.0', status: 'healthy', description: 'Elasticsearch-backed search', port: '3007', createdAt: datetime()})
      CREATE (cache:Service {id: 'svc-cache', name: 'Cache Service', type: 'infrastructure', team: 'Platform', language: 'Go', version: '1.0.0', status: 'healthy', description: 'Redis cache layer', port: '6379', createdAt: datetime()})
      CREATE (db:Service {id: 'svc-db', name: 'Database Proxy', type: 'infrastructure', team: 'Platform', language: 'Go', version: '1.2.0', status: 'healthy', description: 'PostgreSQL connection pooler', port: '5432', createdAt: datetime()})
      CREATE (analytics:Service {id: 'svc-analytics', name: 'Analytics Service', type: 'service', team: 'Data', language: 'Python', version: '2.2.1', status: 'healthy', description: 'Event tracking and analytics', port: '3008', createdAt: datetime()})
      CREATE (ml:Service {id: 'svc-ml', name: 'ML Recommender', type: 'service', team: 'Data', language: 'Python', version: '1.0.3', status: 'degraded', description: 'ML-powered product recommendations', port: '3009', createdAt: datetime()})

      CREATE (api)-[:DEPENDS_ON {type: 'sync', protocol: 'HTTP', latency: '12ms', criticality: 'critical'}]->(auth)
      CREATE (api)-[:DEPENDS_ON {type: 'sync', protocol: 'HTTP', latency: '8ms', criticality: 'critical'}]->(user)
      CREATE (api)-[:DEPENDS_ON {type: 'sync', protocol: 'HTTP', latency: '15ms', criticality: 'high'}]->(order)
      CREATE (api)-[:DEPENDS_ON {type: 'sync', protocol: 'HTTP', latency: '5ms', criticality: 'high'}]->(search)
      CREATE (api)-[:DEPENDS_ON {type: 'sync', protocol: 'HTTP', latency: '20ms', criticality: 'medium'}]->(ml)
      CREATE (order)-[:DEPENDS_ON {type: 'sync', protocol: 'gRPC', latency: '3ms', criticality: 'critical'}]->(payment)
      CREATE (order)-[:DEPENDS_ON {type: 'sync', protocol: 'gRPC', latency: '5ms', criticality: 'high'}]->(inventory)
      CREATE (order)-[:DEPENDS_ON {type: 'async', protocol: 'Kafka', latency: '50ms', criticality: 'medium'}]->(notify)
      CREATE (payment)-[:DEPENDS_ON {type: 'async', protocol: 'Kafka', latency: '30ms', criticality: 'medium'}]->(notify)
      CREATE (user)-[:DEPENDS_ON {type: 'sync', protocol: 'Redis', latency: '1ms', criticality: 'high'}]->(cache)
      CREATE (auth)-[:DEPENDS_ON {type: 'sync', protocol: 'Redis', latency: '1ms', criticality: 'critical'}]->(cache)
      CREATE (order)-[:DEPENDS_ON {type: 'sync', protocol: 'SQL', latency: '8ms', criticality: 'critical'}]->(db)
      CREATE (user)-[:DEPENDS_ON {type: 'sync', protocol: 'SQL', latency: '6ms', criticality: 'critical'}]->(db)
      CREATE (payment)-[:DEPENDS_ON {type: 'sync', protocol: 'SQL', latency: '4ms', criticality: 'critical'}]->(db)
      CREATE (inventory)-[:DEPENDS_ON {type: 'sync', protocol: 'SQL', latency: '5ms', criticality: 'high'}]->(db)
      CREATE (analytics)-[:DEPENDS_ON {type: 'async', protocol: 'Kafka', latency: '100ms', criticality: 'low'}]->(db)
      CREATE (ml)-[:DEPENDS_ON {type: 'sync', protocol: 'HTTP', latency: '200ms', criticality: 'medium'}]->(analytics)
      CREATE (search)-[:DEPENDS_ON {type: 'sync', protocol: 'Redis', latency: '2ms', criticality: 'medium'}]->(cache)
    `);

    res.json({ success: true, message: 'Demo data seeded with 12 services and 18 dependencies' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  } finally {
    await session.close();
  }
});

module.exports = router;
