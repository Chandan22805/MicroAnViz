import { useState, useEffect } from 'react';
import { api } from '../utils/api';

const STATUS_COLOR = { healthy: '#00ff88', degraded: '#ffcc00', down: '#ff4466' };
const TYPE_COLOR = { gateway: '#aa66ff', service: '#00e5ff', infrastructure: '#ff8800', database: '#ff66aa' };

const Badge = ({ cls, children }) => (
  <span className={`dep-badge badge-${cls}`}>{children}</span>
);

export default function ServiceDetail({ serviceId, services, onRefresh, onDelete, onAddDep, toast }) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [showAddDep, setShowAddDep] = useState(false);
  const [depForm, setDepForm] = useState({ targetId: '', type: 'sync', protocol: 'HTTP', latency: '', criticality: 'medium' });
  const [criticalPaths, setCriticalPaths] = useState([]);

  useEffect(() => {
    if (!serviceId) { setDetail(null); return; }
    setLoading(true);
    api.getService(serviceId)
      .then(d => { setDetail(d); })
      .catch(e => toast(e.message, 'error'))
      .finally(() => setLoading(false));

    api.getCriticalPath(serviceId)
      .then(paths => setCriticalPaths(paths))
      .catch(() => {});
  }, [serviceId]);

  const handleAddDep = async () => {
    if (!depForm.targetId) return;
    try {
      await api.addDependency(serviceId, depForm);
      toast('Dependency added', 'success');
      setShowAddDep(false);
      setDepForm({ targetId: '', type: 'sync', protocol: 'HTTP', latency: '', criticality: 'medium' });
      await onRefresh();
      const d = await api.getService(serviceId);
      setDetail(d);
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const handleRemoveDep = async (targetId) => {
    try {
      await api.removeDependency(serviceId, targetId);
      toast('Dependency removed', 'success');
      await onRefresh();
      const d = await api.getService(serviceId);
      setDetail(d);
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  if (loading) return <div className="empty"><div className="spinner" /></div>;
  if (!detail) return (
    <div className="empty">
      <div className="empty-icon">◈</div>
      <div className="empty-text">Click a node on the graph<br />to inspect its details</div>
    </div>
  );

  const availableTargets = services.filter(s => s.id !== serviceId && !detail.outgoing?.some(o => o.targetId === s.id));

  return (
    <div>
      <div className="detail-header">
        <div className="detail-icon" style={{ background: `${TYPE_COLOR[detail.type] || '#00e5ff'}18` }}>
          <span style={{ color: TYPE_COLOR[detail.type] }}>
            {detail.type === 'gateway' ? '⬡' : detail.type === 'infrastructure' ? '▣' : '◈'}
          </span>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="detail-name">{detail.name}</div>
          <div className="detail-meta">{detail.team} · v{detail.version}</div>
        </div>
        <span className={`dep-badge badge-${detail.status}`} style={{ flexShrink: 0 }}>
          {detail.status}
        </span>
      </div>

      {detail.description && (
        <div style={{ fontSize: 11, color: 'var(--text2)', marginBottom: 14, lineHeight: 1.5 }}>
          {detail.description}
        </div>
      )}

      <div className="info-grid">
        <div className="info-cell">
          <div className="info-cell-label">Type</div>
          <div className="info-cell-value" style={{ color: TYPE_COLOR[detail.type] }}>{detail.type}</div>
        </div>
        <div className="info-cell">
          <div className="info-cell-label">Language</div>
          <div className="info-cell-value">{detail.language || '—'}</div>
        </div>
        <div className="info-cell">
          <div className="info-cell-label">Port</div>
          <div className="info-cell-value">{detail.port || '—'}</div>
        </div>
        <div className="info-cell">
          <div className="info-cell-label">Version</div>
          <div className="info-cell-value">{detail.version}</div>
        </div>
      </div>

      {/* Outgoing deps */}
      <div className="deps-section">
        <div className="deps-title">
          <span>↗</span> Depends On
          <span style={{ marginLeft: 'auto', color: 'var(--text3)', fontSize: 9 }}>
            {detail.outgoing?.length || 0} services
          </span>
        </div>
        {detail.outgoing?.length ? detail.outgoing.map(d => (
          <div key={d.targetId} className="dep-item">
            <span className="dep-item-name" style={{ fontSize: 11 }}>{d.targetName}</span>
            <Badge cls={d.type}>{d.type}</Badge>
            <Badge cls={d.protocol?.toLowerCase()}>{d.protocol}</Badge>
            <button
              onClick={() => handleRemoveDep(d.targetId)}
              style={{ color: 'var(--red)', fontSize: 10, marginLeft: 2 }}
              title="Remove"
            >✕</button>
          </div>
        )) : <div style={{ fontSize: 10, color: 'var(--text3)' }}>No outgoing dependencies</div>}

        <button
          className="btn btn-ghost"
          style={{ width: '100%', marginTop: 8, justifyContent: 'center' }}
          onClick={() => setShowAddDep(v => !v)}
        >
          {showAddDep ? '✕ Cancel' : '+ Add Dependency'}
        </button>

        {showAddDep && (
          <div style={{ background: 'var(--bg3)', borderRadius: 'var(--r2)', padding: 10, marginTop: 8 }}>
            <div className="form-group">
              <label>Target Service</label>
              <select value={depForm.targetId} onChange={e => setDepForm(p => ({ ...p, targetId: e.target.value }))}>
                <option value="">Select service...</option>
                {availableTargets.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Type</label>
                <select value={depForm.type} onChange={e => setDepForm(p => ({ ...p, type: e.target.value }))}>
                  <option value="sync">Sync</option>
                  <option value="async">Async</option>
                </select>
              </div>
              <div className="form-group">
                <label>Protocol</label>
                <select value={depForm.protocol} onChange={e => setDepForm(p => ({ ...p, protocol: e.target.value }))}>
                  <option>HTTP</option>
                  <option>gRPC</option>
                  <option>Kafka</option>
                  <option>Redis</option>
                  <option>SQL</option>
                  <option>WebSocket</option>
                </select>
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Latency</label>
                <input placeholder="e.g. 12ms" value={depForm.latency} onChange={e => setDepForm(p => ({ ...p, latency: e.target.value }))} />
              </div>
              <div className="form-group">
                <label>Criticality</label>
                <select value={depForm.criticality} onChange={e => setDepForm(p => ({ ...p, criticality: e.target.value }))}>
                  <option>critical</option>
                  <option>high</option>
                  <option>medium</option>
                  <option>low</option>
                </select>
              </div>
            </div>
            <button className="btn btn-accent" style={{ width: '100%', justifyContent: 'center' }} onClick={handleAddDep}>
              Add Dependency
            </button>
          </div>
        )}
      </div>

      {/* Incoming deps */}
      <div className="deps-section">
        <div className="deps-title">
          <span>↙</span> Used By
          <span style={{ marginLeft: 'auto', color: 'var(--text3)', fontSize: 9 }}>
            {detail.incoming?.length || 0} services
          </span>
        </div>
        {detail.incoming?.length ? detail.incoming.map(d => (
          <div key={d.source} className="dep-item">
            <span className="dep-item-name">{d.sourceName}</span>
            <Badge cls={d.type}>{d.type}</Badge>
          </div>
        )) : <div style={{ fontSize: 10, color: 'var(--text3)' }}>No incoming dependencies</div>}
      </div>

      {/* Critical paths */}
      {criticalPaths.length > 0 && (
        <div className="deps-section">
          <div className="deps-title"><span>⚡</span> Critical Paths</div>
          {criticalPaths.slice(0, 3).map((p, i) => (
            <div key={i} className="path-item">
              {p.path.map((name, j) => (
                <span key={j}>
                  {j > 0 && <span className="cycle-arrow"> → </span>}
                  <span style={{ color: j === 0 ? 'var(--accent)' : 'var(--text2)' }}>{name}</span>
                </span>
              ))}
            </div>
          ))}
        </div>
      )}

      {/* Delete */}
      <button
        className="btn btn-danger"
        style={{ width: '100%', justifyContent: 'center', marginTop: 8 }}
        onClick={() => {
          if (confirm(`Delete "${detail.name}"? This will remove all its connections.`)) onDelete(serviceId);
        }}
      >
        ✕ Delete Service
      </button>
    </div>
  );
}
