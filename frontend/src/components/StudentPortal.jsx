import React, { useState, useEffect } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
const downloadPermitFile = async (student, papers) => { const c = document.createElement('canvas'); c.width = 1280; c.height = 840; const ctx = c.getContext('2d'); ctx.fillStyle = '#ffffff'; ctx.fillRect(0,0,1280,840); ctx.strokeStyle = '#091342'; ctx.lineWidth = 8; ctx.strokeRect(20,20,1240,800); ctx.strokeStyle = '#b59a3a'; ctx.lineWidth = 3; ctx.strokeRect(30,30,1220,780); ctx.fillStyle = '#091342'; ctx.font = 'bold 30px Arial'; ctx.fillText('SEETA UNIVERSITY  |  OFFICIAL EXAMINATION PERMIT 2026', 54, 78); ctx.fillStyle = '#b59a3a'; ctx.font = 'bold 18px Arial'; ctx.fillText((student.faculty_name || 'ACADEMIC REGISTRY').toUpperCase(), 54, 108); ctx.strokeStyle = '#b59a3a'; ctx.beginPath(); ctx.moveTo(54,124); ctx.lineTo(1226,124); ctx.stroke(); const photoEl = document.querySelector('.official-permit img[alt="Student"]'); if (photoEl && photoEl.complete) { try { ctx.drawImage(photoEl, 54, 145, 145, 165); ctx.strokeStyle = '#091342'; ctx.lineWidth = 2; ctx.strokeRect(54, 145, 145, 165); } catch(e){} } else { ctx.strokeStyle = '#091342'; ctx.strokeRect(54, 145, 145, 165); ctx.fillStyle = '#64748b'; ctx.font = '13px Arial'; ctx.fillText('PASSPORT PHOTO', 68, 232); } ctx.fillStyle = '#0f172a'; ctx.font = '18px Arial'; const info = ['Full Name: ' + student.full_name, 'Registration No: ' + student.reg_no, 'Programme: ' + student.programme + ' (' + (student.course_duration||'3 Years') + ')', 'Academic Level: ' + (student.year_of_study||'Year 1') + '  |  ' + (student.trimester||'Trimester I') + '  |  ' + (student.academic_year||'2025/2026'), 'Study Mode & Campus: ' + (student.study_mode||'Day') + '  |  ' + (student.campus||'Main Campus - Mukono'), 'Permit Status: ' + (student.permit_status===2?'SPECIAL OVERRIDE PERMIT':'ELIGIBLE - CLEARED')]; info.forEach((line,i)=>ctx.fillText(line, 224, 168 + i*28)); const qr = document.querySelector('.official-permit canvas'); if (qr) { ctx.drawImage(qr, 1035, 142, 180, 180); ctx.strokeStyle = '#cbd5e1'; ctx.strokeRect(1035, 142, 180, 180); ctx.fillStyle = '#091342'; ctx.font = 'bold 13px Arial'; ctx.fillText(student.reg_no, 1045, 340); } ctx.fillStyle = '#f8f5e6'; ctx.fillRect(54, 365, 1172, 36); ctx.fillStyle = '#091342'; ctx.font = 'bold 15px Arial'; ctx.fillText('CODE & MODULE', 66, 389); ctx.fillText('DATE & TIME', 440, 389); ctx.fillText('VENUE', 690, 389); ctx.fillText('TYPE', 860, 389); ctx.fillText('INVIGILATOR', 980, 389); ctx.font = '15px Arial'; papers.forEach((p, idx) => { const y = 428 + idx*36; ctx.fillStyle = '#0f172a'; ctx.fillText(((p.module_code||'')+' - '+(p.module_name||'')).slice(0,38), 66, y); ctx.fillText(String(p.exam_date||'').split('T')[0]+' @ '+(p.exam_time||''), 440, y); ctx.fillText((p.venue||'').slice(0,18), 690, y); ctx.fillStyle = p.paper_type==='RETAKE'?'#dc2626':'#15803d'; ctx.fillText(p.paper_type||'NORMAL', 860, y); ctx.fillStyle = '#0f172a'; ctx.fillText((p.invigilator_name||'').slice(0,22), 980, y); }); const fileName = 'Seeta-Permit-' + String(student.reg_no).replace(/[^A-Za-z0-9]/g,'_') + '.png'; try { const dataUrl = c.toDataURL('image/png'); if (window.AndroidPermitSaver?.saveBase64Png) { const savedPath = window.AndroidPermitSaver.saveBase64Png(dataUrl, fileName); if (!String(savedPath).startsWith('ERR:')) { alert('Permit saved to your phone Downloads folder: ' + fileName); return; } } const r = await apiRequest('/api/permit/render-file', { method: 'POST', body: JSON.stringify({ dataUrl, filename: fileName }) }); const dlUrl = apiUrl(r.url); const win = window.open(dlUrl, '_blank'); if (!win) { window.location.href = dlUrl; } alert('Downloading ' + fileName + ' to your phone Downloads folder!'); } catch (err) { const a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = fileName; a.click(); } };
import { apiRequest, apiUrl, assetUrl } from '../api';

export default function StudentPortal({ regNo, token }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    apiRequest('/api/student/' + encodeURIComponent(regNo), { token })
      .then(setData)
      .catch(error => setErr(error.message || 'Local service connection error.'));
  }, [regNo, token]);

  if (err) return <div style={{ padding: '20px', background: '#fee2e2', color: '#991b1b', borderRadius: '8px', fontWeight: 'bold' }}>{err}</div>;
  if (!data) return <div>Loading Student Records...</div>;

  const { student: s } = data;
  const papers = data.papers || data.courses || [];
  const billed = Number(s.total_fees || 1850000);
  const paid = Number(s.amount_paid || 0);
  const balance = Math.max(0, billed - paid);
  const eligible = s.permit_status === 1 || s.permit_status === 2;

  return (
    <div>
      <style>{`@media print { @page { size: A4 portrait; margin: 12mm; } body * { visibility: hidden !important; } .official-permit, .official-permit * { visibility: visible !important; } .official-permit { box-sizing: border-box !important; position: absolute !important; left: 0 !important; top: 0 !important; width: 100% !important; max-width: 100% !important; padding: 16px !important; margin: 0 !important; box-shadow: none !important; } .no-print { display: none !important; } }`}</style>
      <div className="no-print" style={{ background: 'rgba(255,255,255,0.96)', padding: '22px', borderRadius: '8px', marginBottom: '22px', borderLeft: '6px solid ' + (eligible ? '#16a34a' : '#dc2626'), boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <h3 style={{ margin: 0, color: '#091342' }}>Student Academic & Financial Clearance Details</h3>
          <span style={{ padding: '5px 12px', borderRadius: '20px', fontSize: '12px', fontWeight: 'bold', background: eligible ? '#dcfce7' : '#fee2e2', color: eligible ? '#14532d' : '#991b1b' }}>
            {s.permit_status === 2 ? 'SPECIAL OVERRIDE PERMIT' : eligible ? 'ELIGIBLE - CLEARED' : 'NOT ELIGIBLE / SUSPENDED'}
          </span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px', background: '#f8fafc', padding: '14px', borderRadius: '6px', border: '1px solid #cbd5e1', marginBottom: '14px', fontSize: '13.5px', lineHeight: '1.6' }}><div><strong>Full Name:</strong> {s.full_name}</div><div><strong>Registration No:</strong> {s.reg_no}</div><div><strong>Faculty:</strong> {s.faculty_name}</div><div><strong>Programme:</strong> {s.programme}</div><div><strong>Course Duration:</strong> {s.course_duration || '3 Years'}</div><div><strong>Year of Study:</strong> {s.year_of_study || 'Year 1'}</div><div><strong>Trimester:</strong> {s.trimester || 'Trimester I'}</div><div><strong>Year Joined Campus:</strong> {s.year_joined || '2025'}</div><div><strong>Academic Year:</strong> {s.academic_year || '2025/2026'}</div><div><strong>Study Mode / Campus:</strong> {s.study_mode || 'Day'}  |  {s.campus || 'Main Campus - Mukono'}</div></div><div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px' }}>
          <div style={{ background: '#f8fafc', padding: '14px', borderRadius: '6px', border: '1px solid #e2e8f0' }}><small style={{ color: '#64748b', fontWeight: 'bold' }}>TOTAL TUITION</small><h3 style={{ margin: '6px 0 0', color: '#091342' }}>UGX {billed.toLocaleString()}</h3></div>
          <div style={{ background: '#f8fafc', padding: '14px', borderRadius: '6px', border: '1px solid #e2e8f0' }}><small style={{ color: '#64748b', fontWeight: 'bold' }}>AMOUNT PAID</small><h3 style={{ margin: '6px 0 0', color: '#15803d' }}>UGX {paid.toLocaleString()}</h3></div>
          <div style={{ background: '#f8fafc', padding: '14px', borderRadius: '6px', border: '1px solid #e2e8f0' }}><small style={{ color: '#64748b', fontWeight: 'bold' }}>OUTSTANDING BALANCE</small><h3 style={{ margin: '6px 0 0', color: balance > 0 ? '#dc2626' : '#091342' }}>UGX {balance.toLocaleString()}</h3></div>
        </div>
      </div>

      {!eligible ? (
        <div style={{ padding: '20px', background: '#fee2e2', color: '#991b1b', borderRadius: '8px', border: '1px solid #f87171' }}>
          <strong>Status: NOT ELIGIBLE / PERMIT SUSPENDED</strong>
          <ul style={{ marginBottom: 0 }}>
            {!s.fees_cleared && <li>Clear outstanding tuition fees (Balance: UGX {balance.toLocaleString()}).</li>}
            {!s.course_registered && <li>Complete course registration.</li>}
            {s.has_hold === 1 && <li>Contact the Academic Registrar about your active hold.</li>}
          </ul>
        </div>
      ) : (
        <div>
          <div className='no-print' style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '16px' }}><button onClick={() => window.print()} style={{ padding: '10px 20px', background: '#091342', color: '#fff', border: 'none', borderRadius: '5px', fontWeight: 'bold', cursor: 'pointer' }}>Print Official Permit</button><button onClick={() => downloadPermitFile(s, papers)} style={{ padding: '10px 20px', background: '#15803d', color: '#fff', border: 'none', borderRadius: '5px', fontWeight: 'bold', cursor: 'pointer' }}>Save / Download Permit to Phone Storage</button></div>
          <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', paddingBottom: '8px' }}><div className="official-permit" style={{ border: '3px double #091342', borderRadius: '8px', padding: '24px', background: '#fff', minWidth: '760px', maxWidth: '880px', margin: '0 auto', position: 'relative', overflow: 'visible' }}>
            <img src="./seeta.logo.png" alt="" style={{ position: 'absolute', top: '52%', left: '50%', transform: 'translate(-50%, -50%)', width: '250px', opacity: 0.08, pointerEvents: 'none' }} />
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', borderBottom: '2px solid #b59a3a', paddingBottom: '12px', marginBottom: '18px' }}>
              <img src="./seeta.logo.png" alt="" style={{ width: '72px', height: '72px', objectFit: 'contain' }} />
              <div><h2 style={{ margin: 0, color: '#091342' }}>SEETA UNIVERSITY  |  EXAM PERMIT 2026</h2><small style={{ color: '#b59a3a', fontWeight: 'bold' }}>{s.faculty_name}</small></div>
            </div>
            <div className='su-permit-landscape' style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '18px', marginBottom: '18px' }}>
              {s.photo_url ? <img src={assetUrl(s.photo_url)} alt="Student" style={{ width: '110px', height: '120px', objectFit: 'cover', border: '2px solid #091342', borderRadius: '4px' }} /> : <div style={{ width: '110px', height: '120px', border: '2px solid #091342', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '11px' }}>PASSPORT PHOTO</div>}
              <div style={{ flex: 1, minWidth: 0, fontSize: '13.5px', lineHeight: '1.65' }}>
                <p style={{ margin: 0 }}><strong>Name:</strong> {s.full_name}</p>
                <p style={{ margin: 0 }}><strong>Reg No:</strong> {s.reg_no}</p>
                <p style={{ margin: 0 }}><strong>Programme:</strong> {s.programme} ({s.course_duration || '3 Years'})</p><p style={{ margin: 0 }}><strong>Academic Level:</strong> {s.year_of_study || 'Year 1'}  |  {s.trimester || 'Trimester I'}</p>
                <p style={{ margin: 0 }}><strong>Assigned Papers:</strong> {papers.length}</p>
                <p style={{ margin: 0 }}><strong>Status:</strong> <span style={{ color: '#15803d', fontWeight: 'bold' }}>{s.permit_status === 2 ? 'SPECIAL OVERRIDE PERMIT' : 'ELIGIBLE - CLEARED'}</span></p>
              </div>
              <div style={{ textAlign: 'center', flexShrink: 0, width: '134px', padding: '6px', background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '4px' }}><QRCodeCanvas value={s.reg_no} size={240} marginSize={2} level='M' style={{ width: '116px', height: '116px', display: 'block', margin: '0 auto' }} /><div style={{ fontSize: '10px', color: '#091342', fontWeight: 'bold', marginTop: '4px' }}>{s.reg_no}</div></div>
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead><tr style={{ background: '#f8f5e6' }}><th style={{ padding: '8px', border: '1px solid #ccc' }}>Paper</th><th style={{ padding: '8px', border: '1px solid #ccc' }}>Course</th><th style={{ padding: '8px', border: '1px solid #ccc' }}>Date & Time</th><th style={{ padding: '8px', border: '1px solid #ccc' }}>Venue</th><th style={{ padding: '8px', border: '1px solid #ccc' }}>Type</th><th style={{ padding: '8px', border: '1px solid #ccc' }}>Lecturer</th><th style={{ padding: '8px', border: '1px solid #ccc' }}>Invigilator</th></tr></thead>
              <tbody>{papers.map(p => <tr key={p.id || p.course_id}><td style={{ padding: '8px', border: '1px solid #ccc', fontWeight: 'bold' }}>{p.module_code || p.paper_code}<br />{p.module_name}</td><td style={{ padding: '8px', border: '1px solid #ccc' }}>{p.course_name || s.programme}</td><td style={{ padding: '8px', border: '1px solid #ccc' }}>{String(p.exam_date || '').split('T')[0]} @ {p.exam_time}</td><td style={{ padding: '8px', border: '1px solid #ccc' }}>{p.venue}</td><td style={{ padding: '8px', border: '1px solid #ccc', fontWeight: 'bold', color: p.paper_type === 'RETAKE' ? '#dc2626' : '#15803d' }}>{p.paper_type || 'NORMAL'}</td><td style={{ padding: '8px', border: '1px solid #ccc' }}>{p.lecturer_name}</td><td style={{ padding: '8px', border: '1px solid #ccc' }}>{p.invigilator_name}</td></tr>)}</tbody>
            </table>
          </div></div>
        </div>
      )}
    </div>
  );
}






