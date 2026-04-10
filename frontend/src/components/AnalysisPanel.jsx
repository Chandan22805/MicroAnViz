import { useState, useEffect } from 'react';
import { api } from '../utils/api';

export default function AnalysisPanel({ graph, toast }) {
  const [cycles, setCycles] = useState(null);
  const [loading, setLoading] = useState(false);

  const runAnalysis = async () => {
    setLoading(true);
    try {
      const result = await api.detectCircular();
      setCycles(result.cycles);
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  // Stats
  const stats = graph ? {
    total: graph.nodes.length,
    healthy: graph.nodes.filter(n => n.status === 'healthy').length,
    degraded: graph.nodes.filter(n => n.status === 'degraded').length,
    down: graph.nodes.filter(n => n.status === 'down').length,
    edges: graph.edges.length,
    sync: graph.edges.filter(e => e.type === 'sync').length,
    async: graph.edges.filter(e => e.type === 'async').length,
    critical: graph.edges.filter(e => e.criticality === 'critical').length,
    teams: [...new Set(graph.nodes.map(n => n.team).filter(Boolean))],
    protocols: [...new Set(graph.edges.map(e => e.protocol).filter(Boolean))],
    byType: graph.nodes.reduce((acc, n) => { acc[n.type] = (acc[n.type] || 0) + 1; return acc; }, {}),
    // Find most connected
    mostConnected: (() => {
      const counts = {};
      graph.edges.forEach(e => {
        counts[e.source] = (counts[e.source] || 0) + 1;
        counts[e.target] = (counts[e.target] || 0) + 1;
      });
      const maxId = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
      if (!maxId) return null;
      const node = graph.nodes.find(n => n.id === maxId[0]);
      return node ? `${node.name} (${maxId[1]})` : null;
    })(),
  } : null;

  return (
    <div>
      {stats && (
        <>
          <div className="analysis-card">
            <div className="analysis-card-title">
              <span className="icon">📊</span> Overview
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              {[
                ['Services', stats.total, 'var(--accent)'],
                ['Connections', stats.edges, 'var(--purple)'],
                ['Healthy', stats.healthy, 'var(--green)'],
                ['Degraded', stats.degraded, 'var(--yellow)'],
                ['Sync Calls', stats.sync, 'var(--accent)'],
                ['Async Events', stats.async, 'var(--orange)'],
              ].map(([label, val, color]) => (
                <div key={label} style={{ background: 'var(--bg3)', borderRadius: 'var(--r)', padding: '8px 10px' }}>
                  <div style={{ fontSize: 9, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 4 }}>
                    {label}
                  </div>
                  <div style={{ fontSize: 18, fontWeight: 700, color, fontFamily: 'Syne' }}>
                    {val}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="analysis-card">
            <div className="analysis-card-title"><span className="icon">🔥</span> Critical Edges</div>
            <div style={{ fontSize: 11, color: 'var(--text2)', marginBottom: 6 }}>
              {stats.critical} critical dependencies in the graph.
              {stats.critical > 3 && <span style={{ color: 'var(--yellow)' }}> High risk surface.</span>}
            </div>
            {graph.edges.filter(e => e.criticality === 'critical').map((e, i) => {
              const src = graph.nodes.find(n => n.id === e.source);
              const tgt = graph.nodes.find(n => n.id === e.target);
              return src && tgt ? (
                <div key={i} className="dep-item">
                  <span style={{ flex: 1, fontSize: 10 }}>{src.name} → {tgt.name}</span>
                  <span className="dep-badge badge-critical">{e.protocol}</span>
                </div>
              ) : null;
            })}
          </div>

          <div className="analysis-card">
            <div className="analysis-card-title"><span className="icon">🌐</span> Teams & Protocols</div>
            <div style={{ marginBottom: 8 }}>
              <div style={{ fontSize: 10, color: 'var(--text3)', marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.1em' }}>Teams</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {stats.teams.map(t => (
                  <span key={t} className="dep-badge badge-medium">{t}</span>
                ))}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 10, color: 'var(--text3)', marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.1em' }}>Protocols</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {stats.protocols.map(p => (
                  <span key={p} className="dep-badge badge-sync">{p}</span>
                ))}
              </div>
            </div>
            {stats.mostConnected && (
              <div style={{ marginTop: 10, fontSize: 10 }}>
                <span style={{ color: 'var(--text3)' }}>Most connected: </span>
                <span style={{ color: 'var(--accent)' }}>{stats.mostConnected}</span>
              </div>
            )}
          </div>
        </>
      )}

      <div className="analysis-card">
        <div className="analysis-card-title"><span className="icon">🔄</span> Circular Dependencies</div>
        <div style={{ fontSize: 11, color: 'var(--text2)', marginBottom: 10, lineHeight: 1.5 }}>
          Detects cycles in the dependency graph that could cause cascading failures.
        </div>
        <button className="btn btn-ghost" style={{ width: '100%', justifyContent: 'center', marginBottom: 10 }} onClick={runAnalysis} disabled={loading}>
          {loading ? <><span className="spinner" style={{ width: 12, height: 12 }} /> Analyzing...</> : '▶ Run Analysis'}
        </button>
        {cycles !== null && (
          cycles.length === 0 ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--green)', fontSize: 12 }}>
              <span>✓</span> No circular dependencies found
            </div>
          ) : (
            <>
              <div style={{ color: 'var(--red)', fontSize: 11, marginBottom: 6 }}>
                ⚠ {cycles.length} cycle(s) detected:
              </div>
              {cycles.map((cycle, i) => (
                <div key={i} className="cycle-item">
                  {cycle.map((name, j) => (
                    <span key={j}>
                      {j > 0 && <span className="cycle-arrow"> → </span>}
                      {name}
                    </span>
                  ))}
                </div>
              ))}
            </>
          )
        )}
      </div>
    </div>
  );
}
