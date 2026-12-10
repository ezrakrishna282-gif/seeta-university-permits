import React, { useState, useEffect } from 'react';
import { apiRequest } from '../api';
export default function FinancePanel({ registry, setRegistry, syncAndCacheRegistry, feePolicy, token, setMsg, load, setShowFinance, assetUrl, card, inp }) {
  const E = React.createElement;
  const [selectedFinReg, setSelectedFinReg] = useState('');
  const [finSearch, setFinSearch] = useState('');
  const [eligFilter, setEligFilter] = useState('ALL');
  const [finForm, setFinForm] = useState({ reg_no: '', amount: '', provider: 'MTN MoMo', payment_date: new Date().toISOString().slice(0, 10) });
  const [payLedger, setPayLedger] = useState(() => { try { return JSON.parse(localStorage.getItem('seeta_payment_ledger') || '[]'); } catch { return []; } });
  useEffect(() => {
    apiRequest('/api/finance/ledger', { token }).then(d => {
      if (Array.isArray(d?.payments) && d.payments.length) {
        setPayLedger(prev => { const m = [...d.payments, ...prev.filter(x => !d.payments.some(y => y.tx_ref === x.tx_ref))].slice(0, 200); try { localStorage.setItem('seeta_payment_ledger', JSON.stringify(m)); } catch {} return m; });
      }
    }).catch(() => {});
  }, [token]);
  const students = Array.isArray(registry?.students) ? registry.students : [];
  const minPct = Number(feePolicy?.minPercent ?? 60);  const recordAutoPayment = async (e) => {
    e.preventDefault();
    const rNo = String(finForm.reg_no || '').trim().toUpperCase(), amt = Number(finForm.amount || 0);
    if (!rNo || amt <= 0) { if (setMsg) setMsg('Select a student and enter a valid payment amount.'); return; }
    const target = students.find(s => String(s.reg_no || '').trim().toUpperCase() === rNo);
    const txRef = 'TX-' + Date.now(), pDate = finForm.payment_date || new Date().toISOString().slice(0, 10), prov = finForm.provider || 'MTN MoMo';
    if (target) {
      const newPaid = Number(target.amount_paid || 0) + amt, tot = Number(target.total_fees || 1850000);
      const newStatus = Number(target.permit_status) === 2 ? 2 : ((tot > 0 ? (newPaid / tot) * 100 : 100) >= minPct ? 1 : 0);
      const rec = { id: txRef, tx_ref: txRef, reg_no: target.reg_no, full_name: target.full_name, amount: amt, total_paid: newPaid, total_fees: tot, payment_date: pDate, provider: prov, permit_status: newStatus };
      setPayLedger(prev => { const next = [rec, ...prev].slice(0, 200); try { localStorage.setItem('seeta_payment_ledger', JSON.stringify(next)); } catch {} return next; });
      if (setRegistry && syncAndCacheRegistry) setRegistry(p => syncAndCacheRegistry({ ...p, students: p.students.map(x => x.reg_no === target.reg_no ? { ...x, amount_paid: newPaid, permit_status: newStatus } : x) }));
      setSelectedFinReg(target.reg_no);
      if (setMsg) setMsg('Recorded UGX ' + amt.toLocaleString() + ' via ' + prov + ' (' + pDate + ') for ' + target.full_name + ' - Eligibility: ' + (newStatus ? 'CLEARED' : 'HELD'));
    }
    setFinForm({ ...finForm, amount: '' });
    try { const r = await apiRequest('/api/finance/payment-webhook', { token, method: 'POST', body: JSON.stringify({ reg_no: rNo, amount: amt, provider: prov, payment_date: pDate, tx_ref: txRef }) }); if (r?.message && setMsg) setMsg(r.message); if (load) load(); } catch {}
  };
  const st = students.find(s => String(s.reg_no || '').toUpperCase() === String(selectedFinReg || finForm.reg_no || '').toUpperCase());
  const tot = st ? Number(st.total_fees || 1850000) : 0, paid = st ? Number(st.amount_paid || 0) : 0, bal = Math.max(0, tot - paid);
  const pct = tot > 0 ? Math.min(100, Math.round((paid / tot) * 100)) : 100, ok = st ? Number(st.permit_status) > 0 : false;
  const sumBilled = students.reduce((a, s) => a + Number(s.total_fees || 1850000), 0), sumPaid = students.reduce((a, s) => a + Number(s.amount_paid || 0), 0), sumBal = Math.max(0, sumBilled - sumPaid);
  const collRate = sumBilled > 0 ? Math.min(100, Math.round((sumPaid / sumBilled) * 100)) : 100;
  const rows = students.filter(s => (!finSearch || [s.full_name, s.reg_no, s.programme].join(' ').toLowerCase().includes(finSearch.toLowerCase())) && (eligFilter === 'ALL' || (eligFilter === 'CLEARED' && Number(s.permit_status) > 0) || (eligFilter === 'HELD' && Number(s.permit_status) === 0)));
  const lbl = { fontSize: '11px', fontWeight: '800', color: '#091342', display: 'block', marginBottom: '3px' };
  const th = { padding: '8px 10px', background: '#091342', color: '#fde047', textAlign: 'left', fontSize: '11px', fontWeight: '800', whiteSpace: 'nowrap' };
  const td = { padding: '7px 10px', borderBottom: '1px solid #e2e8f0', fontSize: '12px', verticalAlign: 'middle' };
  const badge = (cl, ov) => ({ padding: '3px 9px', borderRadius: '999px', fontSize: '10px', fontWeight: '800', display: 'inline-block', background: ov ? '#fef9c3' : cl ? '#dcfce7' : '#fee2e2', color: ov ? '#854d0e' : cl ? '#15803d' : '#dc2626', border: '1px solid ' + (ov ? '#fde047' : cl ? '#86efac' : '#fca5a5') });
  return E('div', { style: { ...(card || {}), borderTop: '5px solid #b59a3a', background: '#ffffff', display: 'grid', gap: '14px', boxShadow: '0 10px 28px rgba(9,19,66,0.12)' } },
    E('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', borderBottom: '2px solid #e2e8f0', paddingBottom: '10px' } },
      E('div', null, E('div', { style: { fontSize: '11px', fontWeight: '800', color: '#b59a3a', letterSpacing: '1px' } }, 'SEETA UNIVERSITY BURSAR & CLEARANCE DESK'), E('h3', { style: { margin: '2px 0 0', color: '#091342', fontSize: '18px', fontWeight: '900' } }, 'MoMo & Bank Automated Tuition Ledger')),
      E('button', { type: 'button', onClick: () => setShowFinance(false), style: { background: '#091342', color: '#fff', border: 0, padding: '8px 14px', borderRadius: '6px', fontWeight: '700', fontSize: '12px', cursor: 'pointer' } }, 'Close Ledger')
    ),
    E('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: '10px' } },
      [['Total Tuition Billed', 'UGX ' + sumBilled.toLocaleString(), '#091342'], ['Total Collected', 'UGX ' + sumPaid.toLocaleString(), '#15803d'], ['Outstanding Balance', 'UGX ' + sumBal.toLocaleString(), '#dc2626'], ['Collection Rate (' + minPct + '% Rule)', collRate + '%', '#b59a3a']].map(([k, v, c]) => E('div', { key: k, style: { background: '#f8fafc', padding: '10px 12px', borderRadius: '8px', border: '1px solid #e2e8f0', borderLeft: '4px solid ' + c } }, E('div', { style: { fontSize: '11px', fontWeight: '700', color: '#64748b' } }, k), E('div', { style: { fontSize: '15px', fontWeight: '900', color: c, marginTop: '2px' } }, v)))
    ),
    st && E('div', { style: { display: 'flex', gap: '16px', alignItems: 'center', flexWrap: 'wrap', background: 'linear-gradient(135deg, #060d2e 0%, #091342 100%)', color: '#fff', padding: '14px 16px', borderRadius: '10px', border: '2px solid #b59a3a' } },
      st.photo_url ? E('img', { src: assetUrl ? assetUrl(st.photo_url) : st.photo_url, alt: '', style: { width: '76px', height: '86px', objectFit: 'cover', borderRadius: '8px', border: '2px solid #fde047', background: '#fff' } }) : E('div', { style: { width: '76px', height: '86px', borderRadius: '8px', border: '2px solid #fde047', background: 'rgba(255,255,255,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px', fontWeight: '800', color: '#fde047' } }, 'NO PHOTO'),
      E('div', { style: { flex: 1, minWidth: '220px', fontSize: '13px', lineHeight: '1.65' } },
        E('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' } }, E('span', { style: { fontSize: '16px', fontWeight: '900', color: '#fde047' } }, st.full_name), E('span', { style: badge(ok, Number(st.permit_status) === 2) }, Number(st.permit_status) === 2 ? 'SPECIAL OVERRIDE' : ok ? 'ELIGIBLE / CLEARED' : 'HELD (<' + minPct + '%)')),
        E('div', { style: { color: '#e2e8f0' } }, E('b', null, 'Reg No: '), st.reg_no, ' | ', E('b', null, 'Gender: '), st.gender || 'Male', ' | ', E('b', null, 'Course: '), st.programme),
        E('div', { style: { marginTop: '4px' } }, E('b', null, 'Tuition: '), 'UGX ' + tot.toLocaleString(), ' | ', E('span', { style: { color: '#86efac', fontWeight: '800' } }, 'Paid: UGX ' + paid.toLocaleString() + ' (' + pct + '%)'), ' | ', E('span', { style: { color: bal > 0 ? '#fca5a5' : '#86efac', fontWeight: '800' } }, 'Balance: UGX ' + bal.toLocaleString())),
        E('div', { style: { width: '100%', height: '7px', background: 'rgba(255,255,255,0.2)', borderRadius: '999px', overflow: 'hidden', marginTop: '6px' } }, E('div', { style: { width: pct + '%', height: '100%', background: ok ? '#22c55e' : '#f59e0b' } }))
      )
    ),
    E('form', { onSubmit: recordAutoPayment, style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: '10px', background: '#f0fdf4', padding: '12px', borderRadius: '8px', border: '1.5px solid #0f766e', alignItems: 'end' } },
      E('div', null, E('label', { style: lbl }, 'Student Reg No *'), E('input', { style: inp, list: 'dl-fin-s', placeholder: 'Select or Type Reg No', value: finForm.reg_no, onChange: e => { const v = e.target.value.toUpperCase(); setFinForm({ ...finForm, reg_no: v }); setSelectedFinReg(v); }, required: true }), E('datalist', { id: 'dl-fin-s' }, students.map(s => E('option', { key: s.reg_no, value: s.reg_no }, s.full_name)))),
      E('div', null, E('label', { style: lbl }, 'Amount Paid (UGX) *'), E('input', { style: inp, type: 'number', min: 1, placeholder: 'e.g. 500000', value: finForm.amount, onChange: e => setFinForm({ ...finForm, amount: e.target.value }), required: true })),
      E('div', null, E('label', { style: lbl }, 'Payment Channel *'), E('select', { style: inp, value: finForm.provider, onChange: e => setFinForm({ ...finForm, provider: e.target.value }) }, ['MTN MoMo', 'Airtel Money', 'SchoolPay', 'Stanbic Bank', 'Centenary Bank', 'DFCU Bank'].map(m => E('option', { key: m, value: m }, m)))),
      E('div', null, E('label', { style: lbl }, 'Payment Date *'), E('input', { style: inp, type: 'date', value: finForm.payment_date, onChange: e => setFinForm({ ...finForm, payment_date: e.target.value }), required: true })),
      E('button', { type: 'submit', style: { background: '#0f766e', color: '#fff', border: 0, padding: '9px 14px', borderRadius: '6px', fontWeight: '800', fontSize: '12px', cursor: 'pointer', minHeight: '36px' } }, 'Post & Auto-Clear')
    ),
    E('div', { style: { display: 'grid', gap: '8px' } },
      E('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' } },
        E('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } }, E('strong', { style: { fontSize: '13px', color: '#091342', marginRight: '4px' } }, '1. Student Tuition Directory (' + rows.length + ')'), [['ALL', 'All'], ['CLEARED', 'Cleared'], ['HELD', 'Held']].map(([k, l]) => E('button', { key: k, type: 'button', onClick: () => setEligFilter(k), style: { padding: '4px 10px', borderRadius: '999px', border: '1px solid #cbd5e1', background: eligFilter === k ? '#091342' : '#fff', color: eligFilter === k ? '#fde047' : '#334155', fontSize: '11px', fontWeight: '700', cursor: 'pointer', minHeight: 'auto' } }, l))),
        E('input', { style: { ...inp, maxWidth: '240px', padding: '5px 9px' }, placeholder: 'Filter name, reg no, course...', value: finSearch, onChange: e => setFinSearch(e.target.value) })
      ),
      E('div', { style: { overflowX: 'auto', maxHeight: '240px', border: '1px solid #cbd5e1', borderRadius: '8px', background: '#fff' } },
        E('table', { style: { width: '100%', borderCollapse: 'collapse' } },
          E('thead', null, E('tr', null, ['Photo', 'Student Name', 'Reg No', 'Billed', 'Paid', 'Balance', '%', 'Eligibility', 'Pay'].map(h => E('th', { key: h, style: th }, h)))),
          E('tbody', null, rows.map((s, i) => {
            const sT = Number(s.total_fees || 1850000), sP = Number(s.amount_paid || 0), sB = Math.max(0, sT - sP), sPc = sT > 0 ? Math.min(100, Math.round((sP / sT) * 100)) : 100, sO = Number(s.permit_status) > 0, act = String(selectedFinReg).toUpperCase() === String(s.reg_no).toUpperCase();
            return E('tr', { key: s.reg_no, onClick: () => { setSelectedFinReg(s.reg_no); setFinForm({ ...finForm, reg_no: s.reg_no }); }, style: { background: act ? '#eff6ff' : (i % 2 ? '#f8fafc' : '#fff'), cursor: 'pointer' } },
              E('td', { style: td }, s.photo_url ? E('img', { src: assetUrl ? assetUrl(s.photo_url) : s.photo_url, alt: '', style: { width: '30px', height: '34px', objectFit: 'cover', borderRadius: '4px' } }) : 'N/A'),
              E('td', { style: { ...td, fontWeight: '800', color: '#091342' } }, s.full_name), E('td', { style: td }, s.reg_no), E('td', { style: td }, 'UGX ' + sT.toLocaleString()),
              E('td', { style: { ...td, fontWeight: '800', color: '#0f766e' } }, 'UGX ' + sP.toLocaleString()), E('td', { style: { ...td, fontWeight: '700', color: sB > 0 ? '#dc2626' : '#15803d' } }, 'UGX ' + sB.toLocaleString()),
              E('td', { style: { ...td, fontWeight: '700' } }, sPc + '%'),
              E('td', { style: td }, E('span', { style: badge(sO, Number(s.permit_status) === 2) }, Number(s.permit_status) === 2 ? 'OVERRIDE' : sO ? 'CLEARED' : 'HELD')),
              E('td', { style: td }, E('button', { type: 'button', onClick: ev => { ev.stopPropagation(); setSelectedFinReg(s.reg_no); setFinForm({ ...finForm, reg_no: s.reg_no, amount: sB > 0 ? String(sB) : '' }); }, style: { background: '#091342', color: '#fde047', border: 0, padding: '4px 9px', borderRadius: '5px', fontSize: '11px', fontWeight: '800', cursor: 'pointer', minHeight: 'auto' } }, 'Pay Bal'))
            );
          }))
        )
      )
    ),
    E('div', { style: { display: 'grid', gap: '8px' } },
      E('strong', { style: { fontSize: '13px', color: '#091342' } }, '2. Verified Payment Transactions Ledger (' + payLedger.length + ')'),
      E('div', { style: { overflowX: 'auto', maxHeight: '190px', border: '1px solid #cbd5e1', borderRadius: '8px', background: '#fff' } },
        E('table', { style: { width: '100%', borderCollapse: 'collapse' } },
          E('thead', null, E('tr', null, ['Date', 'Student Name', 'Reg No', 'Amount Paid', 'Channel', 'Ref', 'Status'].map(h => E('th', { key: h, style: th }, h)))),
          E('tbody', null, payLedger.length === 0 ? E('tr', null, E('td', { colSpan: 7, style: { ...td, textAlign: 'center', color: '#64748b', padding: '14px' } }, 'No MoMo or Bank payments posted yet.')) : payLedger.map((p, i) => E('tr', { key: p.tx_ref || i, onClick: () => setSelectedFinReg(p.reg_no), style: { background: i % 2 ? '#f8fafc' : '#fff', cursor: 'pointer' } }, E('td', { style: { ...td, fontWeight: '700' } }, p.payment_date), E('td', { style: { ...td, fontWeight: '800', color: '#091342' } }, p.full_name), E('td', { style: td }, p.reg_no), E('td', { style: { ...td, fontWeight: '800', color: '#15803d' } }, 'UGX ' + Number(p.amount || 0).toLocaleString()), E('td', { style: { ...td, fontWeight: '700' } }, p.provider), E('td', { style: { ...td, fontSize: '11px', color: '#475569' } }, p.tx_ref), E('td', { style: td }, E('span', { style: badge(Number(p.permit_status) > 0, Number(p.permit_status) === 2) }, Number(p.permit_status) > 0 ? 'CLEARED' : 'HELD')))))
        )
      )
    )
  );
}
