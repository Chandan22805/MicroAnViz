import { useState } from 'react';

const DEFAULTS = {
  name: '', type: 'service', team: '', language: '', version: '1.0.0',
  description: '', status: 'healthy', port: '',
};

export default function ServiceModal({ initial, onSubmit, onClose }) {
  const [form, setForm] = useState(initial ? { ...DEFAULTS, ...initial } : { ...DEFAULTS });
  const [loading, setLoading] = useState(false);

  const set = (k, v) => setForm(p => ({ ...p, [k]: v }));

  const handleSubmit = async () => {
    if (!form.name.trim()) return;
    setLoading(true);
    try {
      await onSubmit(form);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-title">
          {initial ? '✎ Edit Service' : '+ New Service'}
        </div>

        <div className="form-group">
          <label>Service Name *</label>
          <input placeholder="e.g. Payment Service" value={form.name} onChange={e => set('name', e.target.value)} autoFocus />
        </div>

        <div className="form-row">
          <div className="form-group">
            <label>Type</label>
            <select value={form.type} onChange={e => set('type', e.target.value)}>
              <option value="service">Service</option>
              <option value="gateway">Gateway</option>
              <option value="infrastructure">Infrastructure</option>
              <option value="database">Database</option>
            </select>
          </div>
          <div className="form-group">
            <label>Status</label>
            <select value={form.status} onChange={e => set('status', e.target.value)}>
              <option value="healthy">Healthy</option>
              <option value="degraded">Degraded</option>
              <option value="down">Down</option>
            </select>
          </div>
        </div>

        <div className="form-row">
          <div className="form-group">
            <label>Team</label>
            <input placeholder="e.g. Platform" value={form.team} onChange={e => set('team', e.target.value)} />
          </div>
          <div className="form-group">
            <label>Language</label>
            <input placeholder="e.g. Node.js" value={form.language} onChange={e => set('language', e.target.value)} />
          </div>
        </div>

        <div className="form-row">
          <div className="form-group">
            <label>Version</label>
            <input placeholder="1.0.0" value={form.version} onChange={e => set('version', e.target.value)} />
          </div>
          <div className="form-group">
            <label>Port</label>
            <input placeholder="e.g. 3000" value={form.port} onChange={e => set('port', e.target.value)} />
          </div>
        </div>

        <div className="form-group">
          <label>Description</label>
          <textarea
            rows={2}
            placeholder="Brief description of this service..."
            value={form.description}
            onChange={e => set('description', e.target.value)}
            style={{ resize: 'vertical', minHeight: 50 }}
          />
        </div>

        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-accent" onClick={handleSubmit} disabled={loading || !form.name.trim()}>
            {loading ? <span className="spinner" style={{ width: 12, height: 12 }} /> : (initial ? 'Save Changes' : 'Create Service')}
          </button>
        </div>
      </div>
    </div>
  );
}
