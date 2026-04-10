import { useState, useEffect, useCallback, useRef } from 'react';
import GraphCanvas from './components/GraphCanvas';
import ServiceDetail from './components/ServiceDetail';
import AnalysisPanel from './components/AnalysisPanel';
import ServiceModal from './components/ServiceModal';
import { api } from './utils/api';
import './index.css';

const STATUS_COLOR = { healthy: '#00ff88', degraded: '#ffcc00', down: '#ff4466' };
const TYPE_COLOR = { gateway: '#aa66ff', service: '#00e5ff', infrastructure: '#ff8800', database: '#ff66aa' };
const SERVICE_ICON = { gateway: '⬡', service: '◈', infrastructure: '▣', database: '⬢' };

export default function App() {
  const [graph, setGraph] = useState(null);
  const [services, setServices] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [rightTab, setRightTab] = useState('detail'); // detail | analyze
  const [graphLoading, setGraphLoading] = useState(true);
  const [connected, setConnected] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [filter, setFilter] = useState('');
  const toastId = useRef(0);

  const toast = useCallback((msg, type = 'info') => {
    const id = ++toastId.current;
    setToasts(p => [...p, { id, msg, type }]);
    setTimeout(() => setToasts(p => p.filter(t => t.id !== id)), 3500);
  }, []);

  const loadGraph = useCallback(async () => {
    try {
      const [g, svcs] = await Promise.all([api.getGraph(), api.getServices()]);
      setGraph(g);
      setServices(svcs);
      setConnected(true);
    } catch {
      setConnected(false);
    } finally {
      setGraphLoading(false);
    }
  }, []);

  useEffect(() => { loadGraph(); }, [loadGraph]);

  const handleCreateService = async (form) => {
    try {
      await api.createService(form);
      toast(`"${form.name}" created`, 'success');
      setShowModal(false);
      await loadGraph();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const handleDeleteService = async (id) => {
    try {
      await api.deleteService(id);
      toast('Service deleted', 'success');
      setSelectedId(null);
      await loadGraph();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const handleSeedDemo = async () => {
    try {
      await api.seedDemo();
      toast('Demo data loaded!', 'success');
      await loadGraph();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const filteredServices = services.filter(s =>
    !filter || s.name.toLowerCase().includes(filter.toLowerCase()) || s.team?.toLowerCase().includes(filter.toLowerCase())
  );

  const stats = graph ? {
    total: graph.nodes.length,
    healthy: graph.nodes.filter(n => n.status === 'healthy').length,
    degraded: graph.nodes.filter(n => n.status === 'degraded').length,
    edges: graph.edges.length,
  } : {};

  return (
    <div className="app">
      {/* TOPBAR */}
      <header className="topbar">
        <div className="topbar-logo" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {/* Replace /logo.svg with your own image e.g. /logo.png */}
          <img src="/logo.svg" alt="ServiceGraph logo" style={{ width: 28, height: 28, borderRadius: 6 }} />
          Service<span>Graph</span>
        </div>
        <div className="topbar-divider" />
        <div className="topbar-stats">
          <div className="topbar-stat">
            <div className={`dot ${connected === false ? 'err' : ''}`} style={connected === null ? { background: 'var(--text3)' } : {}} />
            <span>{connected === null ? 'connecting...' : connected ? 'connected' : 'disconnected'}</span>
          </div>
          {graph && (
            <>
              <div className="topbar-stat">
                <strong>{stats.total}</strong> services
              </div>
              <div className="topbar-stat">
                <div className="dot" />
                <strong style={{ color: 'var(--green)' }}>{stats.healthy}</strong> healthy
              </div>
              {stats.degraded > 0 && (
                <div className="topbar-stat">
                  <div className="dot warn" />
                  <strong style={{ color: 'var(--yellow)' }}>{stats.degraded}</strong> degraded
                </div>
              )}
              <div className="topbar-stat">
                <strong>{stats.edges}</strong> connections
              </div>
            </>
          )}
        </div>
        <div className="topbar-actions">
          {graph?.nodes.length === 0 && (
            <button className="btn btn-green" onClick={handleSeedDemo}>⚡ Load Demo</button>
          )}
          <button className="btn btn-ghost" onClick={loadGraph}>↺ Refresh</button>
          <button className="btn btn-accent" onClick={() => setShowModal(true)}>+ New Service</button>
        </div>
      </header>

      {/* LEFT SIDEBAR — service list */}
      <aside className="sidebar-left">
        <div className="sidebar-section">
          <div className="sidebar-section-title">Services</div>
          <input
            placeholder="Search services..."
            value={filter}
            onChange={e => setFilter(e.target.value)}
            style={{ marginBottom: 0 }}
          />
        </div>
        <div className="service-list">
          {filteredServices.length === 0 && (
            <div className="empty" style={{ paddingTop: 24 }}>
              <div className="empty-icon">◈</div>
              <div className="empty-text">
                {connected === false
                  ? 'Cannot connect to backend'
                  : graph?.nodes.length === 0
                    ? 'No services yet.\nClick "Load Demo" to get started.'
                    : 'No results'}
              </div>
              {graph?.nodes.length === 0 && connected && (
                <button className="btn btn-green" onClick={handleSeedDemo} style={{ marginTop: 8 }}>
                  ⚡ Load Demo Data
                </button>
              )}
            </div>
          )}
          {filteredServices.map(s => (
            <div
              key={s.id}
              className={`service-item${selectedId === s.id ? ' active' : ''}`}
              onClick={() => { setSelectedId(s.id === selectedId ? null : s.id); setRightTab('detail'); }}
            >
              <div
                className="service-item-icon"
                style={{ background: `${TYPE_COLOR[s.type] || '#00e5ff'}18` }}
              >
                <span style={{ color: TYPE_COLOR[s.type] }}>{SERVICE_ICON[s.type] || '◈'}</span>
              </div>
              <div className="service-item-info">
                <div className="service-item-name">{s.name}</div>
                <div className="service-item-meta">{s.team || s.language || s.type}</div>
              </div>
              <div className="status-dot" style={{ background: STATUS_COLOR[s.status] || 'var(--text3)' }} />
            </div>
          ))}
        </div>
      </aside>

      {/* GRAPH CANVAS */}
      <main className="graph-area">
        <div className="graph-bg" />
        {graphLoading && (
          <div className="loading-overlay">
            <div style={{ textAlign: 'center' }}>
              <div className="spinner" style={{ width: 32, height: 32, margin: '0 auto 12px' }} />
              <div style={{ fontSize: 12, color: 'var(--text2)' }}>
                {connected === false ? 'Connecting to Neo4j...' : 'Loading graph...'}
              </div>
            </div>
          </div>
        )}
        {!graphLoading && connected === false && (
          <div className="empty" style={{ height: '100%' }}>
            <div className="empty-icon" style={{ fontSize: 48 }}>⚡</div>
            <div style={{ fontFamily: 'Syne', fontSize: 16, fontWeight: 700, marginBottom: 8 }}>
              Backend Not Connected
            </div>
            <div className="empty-text" style={{ maxWidth: 320 }}>
              Start the Express server on port 3001 and ensure Neo4j is running.
              See the README for setup instructions.
            </div>
            <button className="btn btn-accent" style={{ marginTop: 16 }} onClick={loadGraph}>
              ↺ Retry Connection
            </button>
          </div>
        )}
        {!graphLoading && connected && graph && (
          <GraphCanvas
            graph={graph}
            selectedId={selectedId}
            onSelectNode={id => { setSelectedId(id); if (id) setRightTab('detail'); }}
            onDeleteDep={async (src, tgt) => {
              await api.removeDependency(src, tgt);
              toast('Dependency removed', 'success');
              await loadGraph();
            }}
          />
        )}
      </main>

      {/* RIGHT PANEL */}
      <aside className="sidebar-right">
        <div className="panel-tabs">
          <button
            className={`panel-tab${rightTab === 'detail' ? ' active' : ''}`}
            onClick={() => setRightTab('detail')}
          >
            Inspector
          </button>
          <button
            className={`panel-tab${rightTab === 'analyze' ? ' active' : ''}`}
            onClick={() => setRightTab('analyze')}
          >
            Analysis
          </button>
        </div>
        <div className="panel-body">
          {rightTab === 'detail' ? (
            <ServiceDetail
              serviceId={selectedId}
              services={services}
              onRefresh={loadGraph}
              onDelete={handleDeleteService}
              toast={toast}
            />
          ) : (
            <AnalysisPanel graph={graph} toast={toast} />
          )}
        </div>
      </aside>

      {/* MODAL */}
      {showModal && (
        <ServiceModal
          onSubmit={handleCreateService}
          onClose={() => setShowModal(false)}
        />
      )}

      {/* TOASTS */}
      <div className="toast-container">
        {toasts.map(t => (
          <div key={t.id} className={`toast ${t.type}`}>{t.msg}</div>
        ))}
      </div>
    </div>
  );
}
