import React from 'react';
export default class SafeBoundary extends React.Component {
  constructor(props) { super(props); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  render() {
    if (this.state.err) {
      return (
        <div style={{ padding: '14px', background: '#fff', border: '2px solid #b59a3a', borderRadius: '8px', margin: '8px 0' }}>
          <strong style={{ color: '#091342', display: 'block', marginBottom: '4px' }}>{this.props.label || 'Section'} Auto-Recovered</strong>
          <small style={{ color: '#64748b', display: 'block', marginBottom: '8px' }}>{String(this.state.err?.message || 'Temporary display issue')}</small>
          <button type="button" onClick={() => this.setState({ err: null })} style={{ background: '#091342', color: '#fde047', border: 0, padding: '6px 12px', borderRadius: '6px', fontWeight: '800', fontSize: '12px', cursor: 'pointer' }}>Restore Section</button>
        </div>
      );
    }
    return this.props.children;
  }
}