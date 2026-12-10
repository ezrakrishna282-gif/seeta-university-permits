import React from 'react';
export default function FinancePanel({ st, tot, paid, bal, pct, ok, feePolicy, finForm, setFinForm, setSelectedFinReg, recordAutoPayment, setShowFinance, registry, finSearch, setFinSearch, payLedger, assetUrl, card, inp, lbl }) {
  const th = { padding: '7px 8px', background: '#091342', color: '#fff', textAlign: 'left', fontSize: '11px', whiteSpace: 'nowrap' };
  const td = { padding: '6px 8px', borderBottom: '1px solid #e2e8f0', fontSize: '12px' };
  const rows = registry.students.filter(s => !finSearch || [s.full_name, s.reg_no].join(' ').toLowerCase().includes(finSearch.toLowerCase()));
  return (
    <div style={{ ...card, borderTop: '4px solid #0f766e', display: 'grid', gap: '12px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: '8px' }}>
        <div><h3 style={{ margin: 0, color: '#091342', fontSize: '16px' }}>MoMo &amp; Bank Automated Student Tuition Ledger</h3><small style={{ color: '#475569' }}>Click any row to view student photo, details &amp; record payments.</small></div>
        <button type="button" onClick={() => setShowFinance(false)} style={{ background: '#f1f5f9', border: 0, padding: '6px 12px', borderRadius: '6px', fontWeight: '700', cursor: 'pointer' }}>Close</button>
      </div>
      {st && <div style={{ display: 'flex', gap: '14px', alignItems: 'center', flexWrap: 'wrap', background: '#f8fafc', padding: '12px', borderRadius: '8px', border: '2px solid #091342' }}>
        {st.photo_url ? <img src={assetUrl(st.photo_url)} alt="" style={{ width: '74px', height: '84px', objectFit: 'cover', borderRadius: '6px', border: '2px solid #091342' }} /> : <div style={{ width: '74px', height: '84px', borderRadius: '6px', border: '2px solid #091342', background: '#e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px', fontWeight: '800' }}>NO PHOTO</div>}
        <div style={{ flex: 1, minWidth: '220px', fontSize: '13px', lineHeight: '1.6' }}>
          <div style={{ fontSize: '15px', fontWeight: '900', color: '#091342' }}>{st.full_name}</div>
          <div><b>Reg No:</b> {st.reg_no} | <b>Gender:</b> {st.gender || 'Male'} | <b>Course:</b> {st.programme}</div>
          <div><b>Tuition:</b> UGX {tot.toLocaleString()} | <b style={{ color: '#15803d' }}>Paid: UGX {paid.toLocaleString()} ({pct}%)</b> | <b style={{ color: bal > 0 ? '#dc2626' : '#15803d' }}>Bal: UGX {bal.toLocaleString()}</b></div>
          <span style={{ padding: '2px 8px', borderRadius: '4px', fontWeight: '800', fontSize: '11px', background: ok ? '#dcfce7' : '#fee2e2', color: ok ? '#15803d' : '#dc2626' }}>{Number(st.permit_status) === 2 ? 'OVERRIDE' : ok ? 'CLEARED' : 'HELD (<' + feePolicy.minPercent + '%)'}</span>
        </div>
      </div>}
      <form onSubmit={recordAutoPayment} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(145px,1fr))', gap: '8px', background: '#f0fdf4', padding: '10px', borderRadius: '8px', border: '1px solid #86efac', alignItems: 'end' }}>
        <div><label style={lbl}>Reg No *</label><input style={inp} list="dl-fin-s" value={finForm.reg_no} onChange={e => { const v = e.target.value.toUpperCase(); setFinForm({ ...finForm, reg_no: v }); setSelectedFinReg(v); }} required /><datalist id="dl-fin-s">{registry.students.map(s => <option key={s.reg_no} value={s.reg_no}>{s.full_name}</option>)}</datalist></div>
        <div><label style={lbl}>Amount (UGX) *</label><input style={inp} type="number" min={1} value={finForm.amount} onChange={e => setFinForm({ ...finForm, amount: e.target.value })} required /></div>
        <div><label style={lbl}>Channel *</label><select style={inp} value={finForm.provider} onChange={e => setFinForm({ ...finForm, provider: e.target.value })}>{['MTN MoMo', 'Airtel Money', 'SchoolPay', 'Stanbic Bank', 'Centenary Bank', 'DFCU Bank'].map(m => <option key={m} value={m}>{m}</option>)}</select></div>
        <div><label style={lbl}>Date *</label><input style={inp} type="date" value={finForm.payment_date} onChange={e => setFinForm({ ...finForm, payment_date: e.target.value })} required /></div>
        <button type="submit" style={{ background: '#0f766e', color: '#fff', border: 0, padding: '9px 12px', borderRadius: '6px', fontWeight: '800', fontSize: '12px', cursor: 'pointer' }}>Record &amp; Auto-Update</button>
      </form>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
        <strong style={{ fontSize: '13px', color: '#091342' }}>1. Student Tuition Balances ({registry.students.length})</strong>
        <input style={{ ...inp, maxWidth: '220px', padding: '5px 8px' }} placeholder="Search name or reg no..." value={finSearch} onChange={e => setFinSearch(e.target.value)} />
      </div>
      <div style={{ overflowX: 'auto', maxHeight: '220px', border: '1px solid #cbd5e1', borderRadius: '6px' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr>{['Photo', 'Name', 'Reg No', 'Tuition', 'Paid', 'Balance', '%', 'Status', 'Pay'].map(h => <th key={h} style={th}>{h}</th>)}</tr></thead>
          <tbody>{rows.map((s, i) => {
            const sT = Number(s.total_fees || 1850000), sP = Number(s.amount_paid || 0), sB = Math.max(0, sT - sP), sPc = sT > 0 ? Math.min(100, Math.round((sP / sT) * 100)) : 100, sO = Number(s.permit_status) > 0, act = String(selectedFinReg).toUpperCase() === String(s.reg_no).toUpperCase();
            return (<tr key={s.reg_no} onClick={() => { setSelectedFinReg(s.reg_no); setFinForm({ ...finForm, reg_no: s.reg_no }); }} style={{ background: act ? '#dbeafe' : (i % 2 ? '#f8fafc' : '#fff'), cursor: 'pointer' }}>
              <td style={td}>{s.photo_url ? <img src={assetUrl(s.photo_url)} alt="" style={{ width: '28px', height: '32px', objectFit: 'cover', borderRadius: '4px' }} /> : '-'}</td>
              <td style={{ ...td, fontWeight: '700', color: '#091342' }}>{s.full_name}</td><td style={td}>{s.reg_no}</td><td style={td}>{sT.toLocaleString()}</td>
              <td style={{ ...td, fontWeight: '700', color: '#0f766e' }}>{sP.toLocaleString()}</td><td style={{ ...td, color: sB > 0 ? '#dc2626' : '#15803d' }}>{sB.toLocaleString()}</td>
              <td style={{ ...td, fontWeight: '700' }}>{sPc}%</td><td style={{ ...td, fontWeight: '800', color: sO ? '#15803d' : '#dc2626' }}>{Number(s.permit_status) === 2 ? 'OVERRIDE' : sO ? 'CLEARED' : 'HELD'}</td>
              <td style={td}><button type="button" onClick={ev => { ev.stopPropagation(); setSelectedFinReg(s.reg_no); setFinForm({ ...finForm, reg_no: s.reg_no, amount: sB > 0 ? String(sB) : '' }); }} style={{ background: '#091342', color: '#fde047', border: 0, padding: '3px 7px', borderRadius: '4px', fontSize: '11px', fontWeight: '700', cursor: 'pointer' }}>Pay</button></td>
            </tr>);
          })}</tbody>
        </table>
      </div>
      <strong style={{ fontSize: '13px', color: '#091342' }}>2. Payment Transactions History ({payLedger.length})</strong>
      <div style={{ overflowX: 'auto', maxHeight: '180px', border: '1px solid #cbd5e1', borderRadius: '6px' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr>{['Date', 'Student Name', 'Reg No', 'Amount', 'Channel', 'Ref', 'Eligibility'].map(h => <th key={h} style={th}>{h}</th>)}</tr></thead>
          <tbody>{payLedger.length === 0 ? <tr><td colSpan={7} style={{ ...td, textAlign: 'center', color: '#64748b' }}>No payments recorded yet.</td></tr> : payLedger.map((p, i) => (
            <tr key={p.tx_ref || i} onClick={() => setSelectedFinReg(p.reg_no)} style={{ background: i % 2 ? '#f8fafc' : '#fff', cursor: 'pointer' }}>
              <td style={td}>{p.payment_date}</td><td style={{ ...td, fontWeight: '700', color: '#091342' }}>{p.full_name}</td><td style={td}>{p.reg_no}</td>
              <td style={{ ...td, fontWeight: '700', color: '#15803d' }}>UGX {Number(p.amount || 0).toLocaleString()}</td><td style={td}>{p.provider}</td><td style={{ ...td, fontSize: '11px' }}>{p.tx_ref}</td>
              <td style={{ ...td, fontWeight: '800', color: Number(p.permit_status) > 0 ? '#15803d' : '#dc2626' }}>{Number(p.permit_status) > 0 ? 'CLEARED' : 'HELD'}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}