import { useEffect, useRef, useCallback } from 'react';
import * as d3 from 'd3';

const STATUS_COLOR = {
  healthy: '#00ff88',
  degraded: '#ffcc00',
  down: '#ff4466',
};

const TYPE_COLOR = {
  gateway: '#aa66ff',
  service: '#00e5ff',
  infrastructure: '#ff8800',
  database: '#ff66aa',
};

const EDGE_COLOR = {
  sync: '#00e5ff',
  async: '#ff8800',
};

const CRIT_DASH = {
  critical: null,
  high: '6,3',
  medium: '3,3',
  low: '2,4',
};

const SERVICE_ICON = {
  gateway: '⬡',
  service: '◈',
  infrastructure: '▣',
  database: '⬢',
};

export default function GraphCanvas({ graph, selectedId, onSelectNode, onAddDep, onDeleteDep }) {
  const svgRef = useRef(null);
  const simRef = useRef(null);
  const transformRef = useRef(d3.zoomIdentity);

  const render = useCallback(() => {
    if (!svgRef.current || !graph) return;
    const el = svgRef.current;
    const { width, height } = el.getBoundingClientRect();
    if (!width || !height) return;

    // Clear
    d3.select(el).selectAll('*').remove();

    const nodes = graph.nodes.map(n => ({ ...n }));
    const edges = graph.edges.map(e => ({ ...e }));

    const nodeById = Object.fromEntries(nodes.map(n => [n.id, n]));
    const edgesResolved = edges
      .filter(e => nodeById[e.source] && nodeById[e.target])
      .map(e => ({ ...e, source: nodeById[e.source], target: nodeById[e.target] }));

    const svg = d3.select(el);

    // Defs
    const defs = svg.append('defs');
    // Arrow markers
    ['sync', 'async'].forEach(t => {
      defs.append('marker')
        .attr('id', `arrow-${t}`)
        .attr('viewBox', '0 -5 10 10')
        .attr('refX', 22)
        .attr('refY', 0)
        .attr('markerWidth', 6)
        .attr('markerHeight', 6)
        .attr('orient', 'auto')
        .append('path')
        .attr('d', 'M0,-5L10,0L0,5')
        .attr('fill', EDGE_COLOR[t]);
    });

    // Selected glow
    defs.append('filter').attr('id', 'glow').html(`
      <feGaussianBlur stdDeviation="3" result="blur"/>
      <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
    `);

    const root = svg.append('g').attr('class', 'root');

    // Zoom
    const zoom = d3.zoom()
      .scaleExtent([0.2, 3])
      .on('zoom', e => {
        transformRef.current = e.transform;
        root.attr('transform', e.transform);
      });
    svg.call(zoom).call(zoom.transform, transformRef.current);

    // Simulation
    const sim = d3.forceSimulation(nodes)
      .force('link', d3.forceLink(edgesResolved).id(d => d.id).distance(120).strength(0.6))
      .force('charge', d3.forceManyBody().strength(-400))
      .force('center', d3.forceCenter(width / 2, height / 2))
      .force('collision', d3.forceCollide(40));
    simRef.current = sim;

    // Edges
    const edgeGroup = root.append('g').attr('class', 'edges');
    const link = edgeGroup.selectAll('line')
      .data(edgesResolved)
      .join('line')
      .attr('stroke', d => EDGE_COLOR[d.type] || '#00e5ff')
      .attr('stroke-width', d => d.criticality === 'critical' ? 2 : 1)
      .attr('stroke-dasharray', d => CRIT_DASH[d.criticality] || null)
      .attr('stroke-opacity', 0.5)
      .attr('marker-end', d => `url(#arrow-${d.type})`)
      .style('cursor', 'pointer')
      .on('click', (event, d) => {
        event.stopPropagation();
        if (onDeleteDep && confirm(`Remove dependency: ${d.source.name} → ${d.target.name}?`)) {
          onDeleteDep(d.source.id, d.target.id);
        }
      })
      .on('mouseover', function (_, d) {
        d3.select(this).attr('stroke-opacity', 1).attr('stroke-width', 2);
        tooltip.style('display', 'block')
          .html(`<strong>${d.source.name}</strong> → <strong>${d.target.name}</strong><br/>
            ${d.type} · ${d.protocol} ${d.latency ? `· ${d.latency}` : ''}`);
      })
      .on('mousemove', event => {
        tooltip.style('left', (event.offsetX + 12) + 'px').style('top', (event.offsetY - 10) + 'px');
      })
      .on('mouseout', function (_, d) {
        d3.select(this).attr('stroke-opacity', 0.5)
          .attr('stroke-width', d.criticality === 'critical' ? 2 : 1);
        tooltip.style('display', 'none');
      });

    // Nodes
    const nodeGroup = root.append('g').attr('class', 'nodes');
    const node = nodeGroup.selectAll('g')
      .data(nodes)
      .join('g')
      .attr('class', 'node')
      .style('cursor', 'pointer')
      .call(d3.drag()
        .on('start', (event, d) => {
          if (!event.active) sim.alphaTarget(0.3).restart();
          d.fx = d.x; d.fy = d.y;
        })
        .on('drag', (event, d) => { d.fx = event.x; d.fy = event.y; })
        .on('end', (event, d) => {
          if (!event.active) sim.alphaTarget(0);
          d.fx = null; d.fy = null;
        })
      )
      .on('click', (event, d) => {
        event.stopPropagation();
        onSelectNode(d.id === selectedId ? null : d.id);
      });

    // Node circle
    node.append('circle')
      .attr('r', d => d.type === 'gateway' ? 22 : d.type === 'infrastructure' ? 18 : 16)
      .attr('fill', d => d.id === selectedId ? 'rgba(0,229,255,0.15)' : 'rgba(15,18,24,0.9)')
      .attr('stroke', d => d.id === selectedId ? '#00e5ff' : TYPE_COLOR[d.type] || '#00e5ff')
      .attr('stroke-width', d => d.id === selectedId ? 2.5 : 1.5)
      .attr('filter', d => d.id === selectedId ? 'url(#glow)' : null);

    // Status ring
    node.append('circle')
      .attr('r', d => (d.type === 'gateway' ? 22 : d.type === 'infrastructure' ? 18 : 16) + 4)
      .attr('fill', 'none')
      .attr('stroke', d => STATUS_COLOR[d.status] || '#4a5568')
      .attr('stroke-width', 1)
      .attr('stroke-opacity', 0.3)
      .attr('stroke-dasharray', '3,3');

    // Icon text
    node.append('text')
      .attr('text-anchor', 'middle')
      .attr('dominant-baseline', 'central')
      .attr('font-size', 13)
      .attr('fill', d => TYPE_COLOR[d.type] || '#00e5ff')
      .text(d => SERVICE_ICON[d.type] || '◈');

    // Label
    node.append('text')
      .attr('text-anchor', 'middle')
      .attr('y', d => (d.type === 'gateway' ? 22 : 18) + 10)
      .attr('font-size', 10)
      .attr('font-family', 'Syne, sans-serif')
      .attr('font-weight', 600)
      .attr('fill', '#e2e8f4')
      .text(d => d.name);

    // Status dot
    node.append('circle')
      .attr('cx', d => d.type === 'gateway' ? 16 : 12)
      .attr('cy', d => -(d.type === 'gateway' ? 16 : 12))
      .attr('r', 4)
      .attr('fill', d => STATUS_COLOR[d.status] || '#4a5568')
      .attr('stroke', '#0a0c10')
      .attr('stroke-width', 1.5);

    // Tooltip
    const tooltip = d3.select(el.parentElement)
      .selectAll('.graph-tooltip')
      .data([1])
      .join('div')
      .attr('class', 'graph-tooltip')
      .style('position', 'absolute')
      .style('background', '#141820')
      .style('border', '1px solid #252e40')
      .style('border-radius', '6px')
      .style('padding', '8px 12px')
      .style('font-size', '11px')
      .style('font-family', "'Space Mono', monospace")
      .style('color', '#e2e8f4')
      .style('pointer-events', 'none')
      .style('display', 'none')
      .style('z-index', '50')
      .style('line-height', '1.6');

    // Click outside to deselect
    svg.on('click', () => onSelectNode(null));

    // Tick
    sim.on('tick', () => {
      link
        .attr('x1', d => d.source.x)
        .attr('y1', d => d.source.y)
        .attr('x2', d => d.target.x)
        .attr('y2', d => d.target.y);

      node.attr('transform', d => `translate(${d.x},${d.y})`);
    });

    // Expose zoom controls
    el._zoom = zoom;
    el._svg = svg;
  }, [graph, selectedId, onSelectNode, onDeleteDep]);

  useEffect(() => { render(); }, [render]);

  useEffect(() => {
    const handleResize = () => render();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [render]);

  const zoomIn = () => {
    if (!svgRef.current?._svg) return;
    svgRef.current._svg.transition().call(svgRef.current._zoom.scaleBy, 1.3);
  };
  const zoomOut = () => {
    if (!svgRef.current?._svg) return;
    svgRef.current._svg.transition().call(svgRef.current._zoom.scaleBy, 0.77);
  };
  const zoomReset = () => {
    if (!svgRef.current?._svg) return;
    svgRef.current._svg.transition().call(svgRef.current._zoom.transform, d3.zoomIdentity);
    transformRef.current = d3.zoomIdentity;
  };

  return (
    <>
      <svg ref={svgRef} className="graph-svg" />
      <div className="graph-controls">
        <button className="graph-control-btn" onClick={zoomIn} title="Zoom in">+</button>
        <button className="graph-control-btn" onClick={zoomOut} title="Zoom out">−</button>
        <button className="graph-control-btn" onClick={zoomReset} title="Reset zoom" style={{ fontSize: 12 }}>⊙</button>
      </div>
      <div className="graph-legend">
        <div className="graph-legend-title">Connection Type</div>
        <div className="legend-item">
          <div className="legend-line" style={{ background: '#00e5ff' }} />
          Synchronous
        </div>
        <div className="legend-item">
          <div className="legend-line" style={{ background: '#ff8800', backgroundImage: 'repeating-linear-gradient(90deg, #ff8800 0, #ff8800 6px, transparent 6px, transparent 9px)' }} />
          Asynchronous
        </div>
        <div className="graph-legend-title" style={{ marginTop: 4 }}>Service Type</div>
        {Object.entries(TYPE_COLOR).map(([t, c]) => (
          <div key={t} className="legend-item">
            <div style={{ width: 8, height: 8, borderRadius: '50%', background: c, flexShrink: 0 }} />
            {t.charAt(0).toUpperCase() + t.slice(1)}
          </div>
        ))}
      </div>
    </>
  );
}
