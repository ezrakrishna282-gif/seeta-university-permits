import React, { useState } from 'react';
export default function FinancePanel({ st, tot, paid, bal, pct, ok, feePolicy, finForm, setFinForm, setSelectedFinReg, recordAutoPayment, setShowFinance, registry, finSearch, setFinSearch, payLedger, assetUrl, card, inp, lbl }) {
  const [eligFilter, setEligFilter] = useState('ALL');
  const E = React.createElement;
  const sumBilled = registry.students.reduce((a, s) => a + Number(s.total_fees || 1850000), 0);
  const sumPaid = registry.students.reduce((a, s) => a + Number(s.amount_paid || 0), 0);
  const sumBal = Math.max(0, sumBilled - sumPaid);
  const collRate = sumBilled > 0 ? Math.min(100, Math.round((sumPaid / sumBilled) * 100)) : 100;
  const rows = registry.students.filter(s => (!finSearch || [s.full_name, s.reg_no, s.programme].join(' ').toLowerCase().includes(finSearch.toLowerCase())) && (eligFilter === 'ALL' || (eligFilter === 'CLEARED' && Number(s.permit_status) > 0) || (eligFilter === 'HELD' && Number(s.permit_status) === 0)));
  const th = { padding: '9px 10px', background: '#091342', color: '#fde047', textAlign: 'left', fontSize: '11px', fontWeight: '800', letterSpacing: '0.4px', textTransform: 'uppercase', whiteSpace: 'nowrap' };
  const td = { padding: '8px 10px', borderBottom: '1px solid #e2e8f0', fontSize: '12px', verticalAlign: 'middle' };
  const badge = (cl, ov) => ({ padding: '3px 9px', borderRadius: '999px', fontSize: '10px', fontWeight: '800', display: 'inline-block', background: ov ? '#fef9c3' : cl ? '#dcfce7' : '#fee2e2', color: ov ? '#854d0e' : cl ? '#15803d' : '#dc2626', border: '1px solid ' + (ov ? '#fde047' : cl ? '#86efac' : '#fca5a5') });
  return E('div', { style: { ...card, borderTop: '5px solid #b59a3a', background: 'linear-gradient(180deg, #ffffff 0%, #f8fafc 100%)', display: 'grid', gap: '16px', boxShadow: '0 10px 28px rgba(9,19,66,0.12)' } },
    E('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', borderBottom: '2px solid #e2e8f0', paddingBottom: '12px' } },
      E('div', null, E('div', { style: { fontSize: '11px', fontWeight: '800', color: '#b59a3a', letterSpacing: '1px' } }, 'SEETA UNIVERSITY BURSAR & CLEARANCE DESK'), E('h3', { style: { margin: '2px 0 0', color: '#091342', fontSize: '18px', fontWeight: '900' } }, 'MoMo & Bank Automated Tuition Ledger')),
      E('button', { type: 'button', onClick: () => setShowFinance(false), style: { background: '#091342', color: '#fff', border: 0, padding: '8px 14px', borderRadius: '6px', fontWeight: '700', fontSize: '12px', cursor: 'pointer' } }, 'Close Ledger')
    ),
    E('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: '10px' } },
      [['Total Tuition Billed', 'UGX ' + sumBilled.toLocaleString(), '#091342'], ['Total Collected', 'UGX ' + sumPaid.toLocaleString(), '#15803d'], ['Outstanding Balance', 'UGX ' + sumBal.toLocaleString(), '#dc2626'], ['Collection Rate (' + feePolicy.minPercent + '% Rule)', collRate + '%', '#b59a3a']].map(([k, v, c]) => E('div', { key: k, style: { background: '#fff', padding: '10px 12px', borderRadius: '8px', border: '1px solid #e2e8f0', borderLeft: '4px solid ' + c } }, E('div', { style: { fontSize: '11px', fontWeight: '700', color: '#64748b' } }, k), E('div', { style: { fontSize: '15px', fontWeight: '900', color: c, marginTop: '2px' } }, v)))
    ),    st && E('div', { style: { display: 'flex', gap: '16px', alignItems: 'center', flexWrap: 'wrap', background: 'linear-gradient(135deg, #060d2e 0%, #091342 100%)', color: '#fff', padding: '14px 16px', borderRadius: '10px', border: '2px solid #b59a3a' } },
      st.photo_url ? E('img', { src: assetUrl(st.photo_url), alt: '', style: { width: '78px', height: '88px', objectFit: 'cover', borderRadius: '8px', border: '2px solid #fde047', background: '#fff' } }) : E('div', { style: { width: '78px', height: '88px', borderRadius: '8px', border: '2px solid #fde047', background: 'rgba(255,255,255,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px', fontWeight: '800', color: '#fde047' } }, 'NO PHOTO'),
      E('div', { style: { flex: 1, minWidth: '230px', fontSize: '13px', lineHeight: '1.65' } },
        E('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' } }, E('span', { style: { fontSize: '16px', fontWeight: '900', color: '#fde047' } }, st.full_name), E('span', { style: badge(ok, Number(st.permit_status) === 2) }, Number(st.permit_status) === 2 ? 'SPECIAL OVERRIDE' : ok ? 'ELIGIBLE / CLEARED' : 'HELD (BELOW ' + feePolicy.minPercent + '%)')),
        E('div', { style: { color: '#e2e8f0' } }, E('b', null, 'Reg No: '), st.reg_no, ' | ', E('b', null, 'Gender: '), st.gender || 'Male', ' | ', E('b', null, 'Course: '), st.programme),
        E('div', { style: { marginTop: '4px' } }, E('b', null, 'Tuition: '), 'UGX ' + tot.toLocaleString(), ' | ', E('span', { style: { color: '#86efac', fontWeight: '800' } }, 'Paid: UGX ' + paid.toLocaleString() + ' (' + pct + '%)'), ' | ', E('span', { style: { color: bal > 0 ? '#fca5a5' : '#86efac', fontWeight: '800' } }, 'Balance: UGX ' + bal.toLocaleString())),
        E('div', { style: { width: '100%', height: '7px', background: 'rgba(255,255,255,0.2)', borderRadius: '999px', overflow: 'hidden', marginTop: '6px' } }, E('div', { style: { width: pct + '%', height: '100%', background: ok ? '#22c55e' : '#f59e0b' } }))
      )
    ),
    E('form', { onSubmit: recordAutoPayment, style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: '10px', background: '#fff', padding: '12px', borderRadius: '8px', border: '1.5px solid #0f766e', alignItems: 'end' } },
      E('div', null, E('label', { style: lbl }, 'Student Reg No *'), E('input', { style: inp, list: 'dl-fin-s', placeholder: 'Select or Type Reg No', value: finForm.reg_no, onChange: e => { const v = e.target.value.toUpperCase(); setFinForm({ ...finForm, reg_no: v }); setSelectedFinReg(v); }, required: true }), E('datalist', { id: 'dl-fin-s' }, registry.students.map(s => E('option', { key: s.reg_no, value: s.reg_no }, s.full_name)))),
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
          E('thead', null, E('tr', null, ['Photo', 'Student Name', 'Reg No', 'Total Billed', 'Amount Paid', 'Balance Due', 'Progress', 'Eligibility', 'Quick Pay'].map(h => E('th', { key: h, style: th }, h)))),
          E('tbody', null, rows.map((s, i) => {
            const sT = Number(s.total_fees || 1850000), sP = Number(s.amount_paid || 0), sB = Math.max(0, sT - sP), sPc = sT > 0 ? Math.min(100, Math.round((sP / sT) * 100)) : 100, sO = Number(s.permit_status) > 0, act = String(selectedFinReg).toUpperCase() === String(s.reg_no).toUpperCase();
            return E('tr', { key: s.reg_no, onClick: () => { setSelectedFinReg(s.reg_no); setFinForm({ ...finForm, reg_no: s.reg_no }); }, style: { background: act ? '#eff6ff' : (i % 2 ? '#f8fafc' : '#fff'), cursor: 'pointer' } },
              E('td', { style: td }, s.photo_url ? E('img', { src: assetUrl(s.photo_url), alt: '', style: { width: '32px', height: '36px', objectFit: 'cover', borderRadius: '5px', border: '1px solid #091342' } }) : 'N/A'),
              E('td', { style: { ...td, fontWeight: '800', color: '#091342' } }, s.full_name), E('td', { style: { ...td, fontWeight: '600' } }, s.reg_no), E('td', { style: td }, 'UGX ' + sT.toLocaleString()),
              E('td', { style: { ...td, fontWeight: '800', color: '#0f766e' } }, 'UGX ' + sP.toLocaleString()), E('td', { style: { ...td, fontWeight: '700', color: sB > 0 ? '#dc2626' : '#15803d' } }, 'UGX ' + sB.toLocaleString()),
              E('td', { style: td }, E('div', { style: { fontWeight: '800', fontSize: '11px' } }, sPc + '%'), E('div', { style: { width: '58px', height: '5px', background: '#e2e8f0', borderRadius: '99px', overflow: 'hidden' } }, E('div', { style: { width: sPc + '%', height: '100%', background: sO ? '#16a34a' : '#f59e0b' } }))),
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
          E('thead', null, E('tr', null, ['Date', 'Student Name', 'Reg No', 'Amount Paid', 'Payment Channel', 'Transaction Ref', 'Resulting Status'].map(h => E('th', { key: h, style: th }, h)))),
          E('tbody', null, payLedger.length === 0 ? E('tr', null, E('td', { colSpan: 7, style: { ...td, textAlign: 'center', color: '#64748b', padding: '14px' } }, 'No MoMo or Bank payments posted yet.')) : payLedger.map((p, i) => E('tr', { key: p.tx_ref || i, onClick: () => setSelectedFinReg(p.reg_no), style: { background: i % 2 ? '#f8fafc' : '#fff', cursor: 'pointer' } }, E('td', { style: { ...td, fontWeight: '600' } }, p.payment_date), E('td', { style: { ...td, fontWeight: '800', color: '#091342' } }, p.full_name), E('td', { style: td }, p.reg_no), E('td', { style: { ...td, fontWeight: '800', color: '#15803d' } }, 'UGX ' + Number(p.amount || 0).toLocaleString()), E('td', { style: { ...td, fontWeight: '600' } }, p.provider), E('td', { style: { ...td, fontSize: '11px', color: '#475569' } }, p.tx_ref), E('td', { style: td }, E('span', { style: badge(Number(p.permit_status) > 0, Number(p.permit_status) === 2) }, Number(p.permit_status) > 0 ? 'CLEARED' : 'HELD')))))
        )
      )
    )
  );
}
