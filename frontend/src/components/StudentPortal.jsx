import React, { useState, useEffect } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { apiRequest, apiUrl, assetUrl } from '../api';

const DEFAULT_GUIDELINES = [
  '1. This card must be presented to the invigilator upon request during each examination.',
  '2. Entry into the examination hall is strictly prohibited without a valid Examination Permit.',
  '3. Acceptable forms of identification include: a) Original University ID  b) Driving Permit  c) National ID  d) Passport  e) Registration Card',
  '4. Candidates must report to the examination venue at least 30 minutes before the scheduled start time.',
  '5. Mobile phones, tablets, iPads, and unauthorized materials are not permitted inside the examination hall.',
  '6. All students are expected to comply fully with the University Examination Regulations.'
];

const getPermitTheme = (regNo) => {
  let base = { bgColor: '#ffffff', borderColor: '#091342', permitTitle: 'MODULE ONE EXAMINATION PERMIT', guidelines: DEFAULT_GUIDELINES };
  try { const g = JSON.parse(localStorage.getItem('seeta_permit_theme') || '{}'); if (g && typeof g === 'object') base = { ...base, ...g }; } catch {}
  try { const ov = JSON.parse(localStorage.getItem('seeta_permit_ov_' + String(regNo || '').toUpperCase()) || '{}'); if (ov && typeof ov === 'object') base = { ...base, ...ov }; } catch {}
  if (!Array.isArray(base.guidelines) || base.guidelines.length === 0) base.guidelines = DEFAULT_GUIDELINES;
  return base;
};

const downloadPermitFile = async (student, papers, theme) => {
  const c = document.createElement('canvas'); c.width = 1280; c.height = 900;
  const ctx = c.getContext('2d');
  ctx.fillStyle = theme.bgColor || '#ffffff'; ctx.fillRect(0, 0, 1280, 900);
  ctx.strokeStyle = theme.borderColor || '#091342'; ctx.lineWidth = 6; ctx.strokeRect(22, 22, 1236, 856);
  ctx.lineWidth = 2; ctx.strokeRect(32, 32, 1216, 836);
  const logoEl = document.querySelector('.official-permit img[alt="Seeta Logo"]');
  if (logoEl && logoEl.complete) { try { ctx.drawImage(logoEl, 595, 44, 90, 82); } catch {} }
  ctx.fillStyle = '#1e1b2e'; ctx.textAlign = 'center'; ctx.font = 'bold 26px Arial';
  ctx.fillText('SEETA UNIVERSITY', 640, 148);
  ctx.font = 'bold 21px Arial'; ctx.fillText((theme.permitTitle || 'MODULE ONE EXAMINATION PERMIT').toUpperCase(), 640, 178);
  const photoEl = document.querySelector('.official-permit img[alt="Student"]');
  if (photoEl && photoEl.complete) { try { ctx.drawImage(photoEl, 1085, 68, 130, 148); } catch {} }
  else { ctx.fillStyle = '#f8fafc'; ctx.fillRect(1085, 68, 130, 148); ctx.fillStyle = '#475569'; ctx.font = 'bold 12px Arial'; ctx.fillText('PASSPORT PHOTO', 1150, 145); }
  ctx.strokeStyle = theme.borderColor || '#091342'; ctx.lineWidth = 2; ctx.strokeRect(1085, 68, 130, 148);
  ctx.textAlign = 'left'; ctx.fillStyle = '#111827'; ctx.font = 'bold 17px Arial';
  ctx.fillText('Academic Year: ' + (student.academic_year || '2026/2027'), 64, 222);
  ctx.fillText('Trimester: ' + (student.trimester || 'ONE'), 430, 222);
  ctx.fillText('Year of Study: ' + (student.year_of_study || 'TWO'), 730, 222);
  ctx.fillText('Faculty/School: ' + String(student.faculty_name || '').toUpperCase(), 64, 252);
  ctx.fillText('Programme: ' + (student.programme || ''), 730, 252);
  ctx.font = 'bold 18px Arial'; ctx.fillText('Student Details', 64, 290);
  ctx.font = '17px Arial';
  ctx.fillText('Full Name:  ' + (student.full_name || ''), 64, 320);
  ctx.fillText('REG Number:  ' + (student.reg_no || ''), 560, 320);
  ctx.fillText('Gender:  ' + (student.gender || 'M / F'), 980, 320);
  ctx.textAlign = 'center'; ctx.font = 'bold 19px Arial'; ctx.fillText('REGISTERED MODULES', 640, 362);
  const tblX = 64, tblW = 1152;
  ctx.fillStyle = 'rgba(0,0,0,0.04)'; ctx.fillRect(tblX, 376, tblW, 38);
  ctx.strokeStyle = theme.borderColor || '#091342'; ctx.lineWidth = 1.8; ctx.strokeRect(tblX, 376, tblW, 38);
  ctx.textAlign = 'left'; ctx.fillStyle = '#111827'; ctx.font = 'bold 16px Arial';
  ctx.fillText('Module Name', tblX + 14, 401); ctx.fillText('Category', tblX + 490, 401);
  ctx.fillText('Status', tblX + 630, 401); ctx.fillText('Exam Date & Venue', tblX + 835, 401);
  const list = papers.length ? papers : [{ module_code: 'PENDING', module_name: 'No papers assigned yet', paper_type: 'NORMAL', exam_date: 'TBA', venue: 'TBA' }];
  list.slice(0, 6).forEach((p, idx) => {
    const y = 414 + idx * 36; ctx.strokeRect(tblX, y, tblW, 36); ctx.font = '15px Arial';
    ctx.fillText(((p.module_code ? p.module_code + ' - ' : '') + (p.module_name || '')).slice(0, 44), tblX + 14, y + 23);
    ctx.fillText(p.category || 'Core', tblX + 490, y + 23);
    ctx.fillText(p.paper_type === 'RETAKE' ? 'Retake' : 'Normal Progress', tblX + 630, y + 23);
    ctx.fillText((String(p.exam_date || '').split('T')[0] + ' (' + (p.venue || 'TBA') + ')').slice(0, 28), tblX + 835, y + 23);
  });
  const gTop = 414 + Math.min(list.length, 6) * 36 + 34;
  ctx.textAlign = 'center'; ctx.font = 'bold 19px Arial'; ctx.fillText('EXAMINATION GUIDELINES', 520, gTop);
  ctx.textAlign = 'left'; ctx.font = '14.5px Arial';
  (theme.guidelines || DEFAULT_GUIDELINES).forEach((line, idx) => ctx.fillText(String(line).slice(0, 96), 64, gTop + 28 + idx * 24));
  const qr = document.querySelector('.official-permit canvas');
  if (qr) {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(1030, gTop - 6, 176, 198);
    ctx.strokeStyle = theme.borderColor || '#091342'; ctx.strokeRect(1030, gTop - 6, 176, 198);
    ctx.drawImage(qr, 1043, gTop + 4, 150, 150);
    ctx.fillStyle = '#111827'; ctx.textAlign = 'center'; ctx.font = 'bold 12px Arial';
    ctx.fillText(student.reg_no, 1118, gTop + 174);
  }
  const fileName = 'Seeta-Permit-' + String(student.reg_no).replace(/[^A-Za-z0-9]/g, '_') + '.png';
  try {
    const dataUrl = c.toDataURL('image/png');
    if (window.AndroidPermitSaver?.saveBase64Png) {
      const savedPath = window.AndroidPermitSaver.saveBase64Png(dataUrl, fileName);
      if (!String(savedPath).startsWith('ERR:')) { alert('Permit saved to your phone Downloads folder: ' + fileName); return; }
    }
    const r = await apiRequest('/api/permit/render-file', { method: 'POST', body: JSON.stringify({ dataUrl, filename: fileName }) });
    const dlUrl = apiUrl(r.url);
    const win = window.open(dlUrl, '_blank'); if (!win) window.location.href = dlUrl;
    alert('Downloading ' + fileName + ' to your phone Downloads folder!');
  } catch {
    const a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = fileName; a.click();
  }
};

const formatPermitQrText = (st, papersList = []) => {
  const arr = Array.isArray(papersList) ? papersList : (papersList ? [papersList] : []);
  const anyActive = arr.length === 0 || arr.some(p => !p.is_expired);
  const status = !anyActive ? 'OUT OF SERVICE (EXAM DATES PASSED)' : (st.permit_status === 2 ? 'ELIGIBLE - SPECIAL OVERRIDE' : st.permit_status === 1 ? 'ELIGIBLE - CLEARED FOR EXAMS' : 'NOT ELIGIBLE / PERMIT HELD');
  const activePaper = arr.find(p => !p.is_expired) || arr[0];
  const tok = activePaper?.paper_qr_token || st.secure_qr_token || st.reg_no;
  const modLines = arr.length
    ? arr.map((p, i) => `PAPER ${i + 1}: ${p.module_code} - ${p.module_name} | ${String(p.exam_date || '').slice(0, 10)} ${p.exam_time || ''} | ${p.venue || 'HALL'} | LEC: ${p.lecturer_name || 'N/A'} | INV: ${p.invigilator_name || 'N/A'}${p.is_expired ? ' [EXPIRED]' : ''}`)
    : ['PAPERS: NO MODULES ASSIGNED YET'];
  return [
    'SEETA UNIVERSITY - OFFICIAL EXAM PERMIT',
    'STATUS: ' + status,
    'NAME: ' + (st.full_name || ''),
    'REG NO: ' + (st.reg_no || '') + ' | GENDER: ' + ((st.gender && st.gender !== 'M / F' ? st.gender : 'Male')),
    'FACULTY: ' + (st.faculty_name || ''),
    'PROGRAMME: ' + (st.programme || ''),
    '--- MODULES TO BE DONE (' + arr.length + ') ---',
    ...modLines,
    'VERIFY-TOKEN: ' + tok
  ].join('\n');
};
export default function StudentPortal({ regNo, token }) {
    const [data, setData] = useState(() => {
    try {
      const cached = JSON.parse(localStorage.getItem('seeta_instant_permit_' + String(regNo || '').toUpperCase()) || 'null');
      if (cached && cached.student) return cached;
    } catch {}
    return null;
  });
  const [err, setErr] = useState('');
  useEffect(() => { apiRequest('/api/student/' + encodeURIComponent(regNo), { token }).then(d => { if (!d || !d.student) return; setData(d); try { localStorage.setItem('seeta_instant_permit_' + String(regNo || '').toUpperCase(), JSON.stringify(d)); } catch {} }).catch(e => { if (!data) setErr(e.message || 'Connection error.'); }); }, [regNo, token]);
  if (err) return <div style={{ padding: '20px', background: '#fee2e2', color: '#991b1b', borderRadius: '8px', fontWeight: 'bold' }}>{err}</div>;
  if (!data) return <div>Loading Student Records...</div>;
  const s = data?.student || { reg_no: regNo, full_name: regNo, permit_status: 1 };
  const papers = Array.isArray(data.papers) ? data.papers : Array.isArray(data.courses) ? data.courses : [];
  const billed = Number(s?.total_fees || 1850000), paid = Number(s?.amount_paid || 0), balance = Math.max(0, billed - paid);
  const eligible = s?.permit_status === 1 || s?.permit_status === 2;
  const theme = getPermitTheme(s.reg_no), bColor = theme.borderColor || '#091342';
  return (
    <div>
      <style>{`@media print { @page { size: A4 landscape; margin: 8mm; } html, body { visibility: hidden !important; background: #fff !important; } .official-permit, .official-permit * { visibility: visible !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; } .official-permit { position: fixed !important; left: 0 !important; top: 0 !important; width: 100% !important; min-width: 0 !important; max-width: 100% !important; box-sizing: border-box !important; margin: 0 !important; padding: 16px !important; box-shadow: none !important; } .no-print { display: none !important; } }`}</style>
      {/* FIN_MOVED_BELOW */}
      {!eligible ? <div style={{ padding: '20px', background: '#fee2e2', color: '#991b1b', borderRadius: '8px' }}><strong>Status: NOT ELIGIBLE / PERMIT SUSPENDED</strong> (Balance: UGX {balance.toLocaleString()})</div> : (
        <div>
          <div className="no-print" style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '16px' }}>
            <button onClick={() => window.print()} style={{ padding: '10px 20px', background: '#091342', color: '#fff', border: 'none', borderRadius: '5px', fontWeight: 'bold', cursor: 'pointer' }}>Print Official Permit</button>
            <button onClick={() => downloadPermitFile(s, papers, theme)} style={{ padding: '10px 20px', background: '#15803d', color: '#fff', border: 'none', borderRadius: '5px', fontWeight: 'bold', cursor: 'pointer' }}>Save / Download Permit to Phone Storage</button>
          </div>
          <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', paddingBottom: '8px' }}>
            <div className="official-permit" style={{ background: theme.bgColor || '#ffffff', border: '3px double ' + bColor, borderRadius: '6px', padding: '22px 26px', minWidth: '820px', maxWidth: '940px', margin: '0 auto', position: 'relative', color: '#111827', fontFamily: 'Segoe UI, Arial, sans-serif' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px' }}>
                <div style={{ width: '140px' }}><span style={{ display: 'inline-block', padding: '4px 10px', borderRadius: '4px', background: 'rgba(255,255,255,0.85)', border: '1px solid ' + bColor, fontSize: '11px', fontWeight: 'bold', color: '#15803d' }}>{s?.permit_status === 2 ? 'SPECIAL OVERRIDE' : 'VERIFIED CLEARED'}</span></div>
                <div style={{ textAlign: 'center', flex: 1 }}>
                  <img src="./seeta.logo.png" alt="Seeta Logo" style={{ width: '68px', height: '64px', objectFit: 'contain', display: 'block', margin: '0 auto 4px' }} />
                  <div style={{ fontSize: '18px', fontWeight: '900', color: bColor }}>SEETA UNIVERSITY</div>
                  <div style={{ fontSize: '16px', fontWeight: '800', marginTop: '2px' }}>{(theme.permitTitle || 'MODULE ONE EXAMINATION PERMIT').toUpperCase()}</div>
                </div>
                <div style={{ width: '132px', textAlign: 'right' }}>{s.photo_url ? <img src={assetUrl(s.photo_url)} alt="Student" style={{ width: '108px', height: '122px', objectFit: 'cover', border: '2px solid ' + bColor, borderRadius: '3px' }} /> : <div style={{ width: '108px', height: '122px', marginLeft: 'auto', border: '2px solid ' + bColor, borderRadius: '3px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px', fontWeight: 'bold' }}>PASSPORT PHOTO</div>}</div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr 1fr', gap: '6px 16px', fontSize: '13.5px', marginBottom: '10px' }}>
                <div><strong>Academic Year:</strong> {s.academic_year || '2026/2027'}</div>
                <div><strong>Trimester:</strong> {s.trimester || 'ONE'}</div>
                <div><strong>Year of Study:</strong> {s.year_of_study || 'TWO'}</div>
                <div style={{ gridColumn: '1 / 3' }}><strong>Faculty/School:</strong> {String(s.faculty_name || '').toUpperCase()}</div>
                <div><strong>Programme:</strong> {s.programme}</div>
              </div>
              <div style={{ borderTop: '1.5px solid ' + bColor, paddingTop: '8px', marginBottom: '12px' }}>
                <div style={{ fontWeight: '800', fontSize: '14px', marginBottom: '4px', color: bColor }}>Student Details</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1.3fr 0.6fr', gap: '8px 16px', fontSize: '14px' }}>
                  <div><strong>Full Name:</strong> {s.full_name}</div>
                  <div><strong>REG Number:</strong> {s.reg_no}</div>
                  <div><strong>Gender:</strong> {(s.gender && s.gender !== 'M / F' ? s.gender : 'Male')}</div>
                </div>
              </div>
              <div style={{ textAlign: 'center', fontWeight: '900', fontSize: '14.5px', marginBottom: '6px', color: bColor }}>REGISTERED MODULES</div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', background: 'rgba(255,255,255,0.55)', marginBottom: '14px' }}>
                <thead><tr style={{ background: 'rgba(0,0,0,0.04)' }}><th style={{ padding: '7px 10px', border: '1.5px solid ' + bColor, textAlign: 'left' }}>Module Code &amp; Name</th><th style={{ padding: '7px 10px', border: '1.5px solid ' + bColor }}>Lecturer</th><th style={{ padding: '7px 10px', border: '1.5px solid ' + bColor }}>Invigilator</th><th style={{ padding: '7px 10px', border: '1.5px solid ' + bColor }}>Status</th><th style={{ padding: '7px 10px', border: '1.5px solid ' + bColor }}>Date, Time &amp; Room</th></tr></thead>
                <tbody>{papers.length === 0 ? <tr><td colSpan={5} style={{ padding: '10px', border: '1.5px solid ' + bColor, textAlign: 'center', fontStyle: 'italic' }}>No modules assigned yet.</td></tr> : papers.map((p, idx) => <tr key={p.id || idx}><td style={{ padding: '7px 10px', border: '1.5px solid ' + bColor, fontWeight: '600' }}>{p.module_code ? `${p.module_code} - ` : ''}{p.module_name}</td><td style={{ padding: '7px 10px', border: '1.5px solid ' + bColor, textAlign: 'center' }}>{p.lecturer_name || 'Assigned'}</td><td style={{ padding: '7px 10px', border: '1.5px solid ' + bColor, textAlign: 'center' }}>{p.invigilator_name || 'Assigned'}</td><td style={{ padding: '7px 10px', border: '1.5px solid ' + bColor, textAlign: 'center', fontWeight: '600', color: p.is_expired ? '#dc2626' : p.paper_type === 'RETAKE' ? '#b91c1c' : '#111827' }}>{p.is_expired ? 'OUT OF SERVICE' : p.paper_type === 'RETAKE' ? 'Retake' : 'Normal Progress'}</td><td style={{ padding: '7px 10px', border: '1.5px solid ' + bColor, textAlign: 'center', fontWeight: '600' }}>{String(p.exam_date || '').split('T')[0]} {p.exam_time ? `(${p.exam_time})` : ''} {p.venue ? `| ${p.venue}` : ''}</td></tr>)}</tbody>
              </table>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '18px' }}>
                <div style={{ flex: 1 }}><div style={{ textAlign: 'center', fontWeight: '900', fontSize: '14px', marginBottom: '6px', color: bColor }}>EXAMINATION GUIDELINES</div><div style={{ fontSize: '12.5px', lineHeight: '1.55' }}>{(theme.guidelines || DEFAULT_GUIDELINES).map((g, i) => <div key={i}>{g}</div>)}</div></div>
                <div style={{ textAlign: 'center', flexShrink: 0, width: '132px', padding: '7px', background: '#ffffff', border: '2px solid ' + bColor, borderRadius: '4px' }}><QRCodeCanvas value={formatPermitQrText(s, papers)} /><div style={{ fontSize: '9.5px', fontWeight: '800', marginTop: '4px' }}>{s.reg_no}</div><div style={{ fontSize: '8px', color: '#15803d', fontWeight: '700' }}>SCAN TO VERIFY</div></div>
              </div>
            </div>
          </div>
        </div>
      )}
<div className="no-print" style={{ background: 'rgba(255,255,255,0.96)', padding: '20px', borderRadius: '8px', marginBottom: '20px', borderLeft: '6px solid ' + (eligible ? '#16a34a' : '#dc2626') }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <h3 style={{ margin: 0, color: '#091342' }}>Student Academic &amp; Financial Clearance Details</h3>{Array.isArray(s.alerts) && s.alerts.length > 0 && <div style={{fontSize:'12px',background:'#eff6ff',color:'#1e3a8a',padding:'6px 10px',borderRadius:'4px',border:'1px solid #bfdbfe'}}>{s.alerts[0].message}</div>}
          <span style={{ padding: '5px 12px', borderRadius: '20px', fontSize: '12px', fontWeight: 'bold', background: eligible ? '#dcfce7' : '#fee2e2', color: eligible ? '#14532d' : '#991b1b' }}>{s?.permit_status === 2 ? 'SPECIAL OVERRIDE PERMIT' : eligible ? 'ELIGIBLE - CLEARED' : 'NOT ELIGIBLE / SUSPENDED'}</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
          <div style={{ background: '#f8fafc', padding: '12px', borderRadius: '6px', border: '1px solid #e2e8f0' }}><small>TOTAL TUITION</small><h3 style={{ margin: '4px 0 0', color: '#091342' }}>UGX {billed.toLocaleString()}</h3></div>
          <div style={{ background: '#f8fafc', padding: '12px', borderRadius: '6px', border: '1px solid #e2e8f0' }}><small>AMOUNT PAID ({billed > 0 ? Math.round((paid / billed) * 100) : 100}% • Min {s.policy?.minPercent ?? 60}%)</small><h3 style={{ margin: '4px 0 0', color: '#15803d' }}>UGX {paid.toLocaleString()}</h3></div>
          <div style={{ background: '#f8fafc', padding: '12px', borderRadius: '6px', border: '1px solid #e2e8f0' }}><small>BALANCE</small><h3 style={{ margin: '4px 0 0', color: balance > 0 ? '#dc2626' : '#091342' }}>UGX {balance.toLocaleString()}</h3></div>
        </div>
      </div>
    </div>
  );
}
