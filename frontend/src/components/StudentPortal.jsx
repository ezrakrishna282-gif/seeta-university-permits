import React, { useState, useEffect } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { apiRequest, apiUrl, assetUrl } from '../api';

const GUIDELINES = [
  '1. This card must be presented to the invigilator upon request during each examination.',
  '2. Entry into the examination hall is strictly prohibited without a valid Examination Permit.',
  '3. Acceptable forms of identification include: a) Original University ID  b) Driving Permit  c) National ID  d) Passport  e) Registration Card',
  '4. Candidates must report to the examination venue at least 30 minutes before the scheduled start time.',
  '5. Mobile phones, tablets, iPads, and unauthorized materials are not permitted inside the examination hall.',
  '6. All students are expected to comply fully with the University Examination Regulations.'
];

const formatStampDate = () => new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase();

const drawOfficialStamp = (ctx, cx, cy, r, dateStr) => {
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(-0.14);
  ctx.strokeStyle = 'rgba(136,19,55,0.75)'; ctx.fillStyle = 'rgba(136,19,55,0.82)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, r - 6, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, r - 24, 0, Math.PI * 2); ctx.stroke();
  ctx.font = 'bold 11px Arial'; ctx.textAlign = 'center';
  ctx.fillText('SEETA UNIVERSITY', 0, -r + 18);
  ctx.font = 'bold 12px Arial'; ctx.fillText(dateStr, 0, 5);
  ctx.font = 'bold 9px Arial'; ctx.fillText('P.O. BOX 412 MUKONO', 0, r - 11);
  ctx.restore();
};

const downloadPermitFile = async (student, papers) => {
  const c = document.createElement('canvas'); c.width = 1280; c.height = 900;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f9d8e6'; ctx.fillRect(0, 0, 1280, 900);
  ctx.strokeStyle = '#3b0a2a'; ctx.lineWidth = 6; ctx.strokeRect(22, 22, 1236, 856);
  ctx.lineWidth = 2; ctx.strokeRect(32, 32, 1216, 836);
  const logoEl = document.querySelector('.official-permit img[alt="Seeta Logo"]');
  if (logoEl && logoEl.complete) { try { ctx.drawImage(logoEl, 595, 44, 90, 82); } catch {} }
  ctx.fillStyle = '#1e1b2e'; ctx.textAlign = 'center'; ctx.font = 'bold 26px Arial';
  ctx.fillText('SEETA UNIVERSITY', 640, 148);
  ctx.font = 'bold 21px Arial'; ctx.fillText('MODULE ONE EXAMINATION PERMIT', 640, 178);
  const photoEl = document.querySelector('.official-permit img[alt="Student"]');
  if (photoEl && photoEl.complete) { try { ctx.drawImage(photoEl, 1085, 68, 130, 148); } catch {} }
  else { ctx.fillStyle = '#fce7f3'; ctx.fillRect(1085, 68, 130, 148); ctx.fillStyle = '#4c0519'; ctx.font = 'bold 12px Arial'; ctx.fillText('PASSPORT PHOTO', 1150, 145); }
  ctx.strokeStyle = '#3b0a2a'; ctx.lineWidth = 2; ctx.strokeRect(1085, 68, 130, 148);
  drawOfficialStamp(ctx, 1068, 178, 66, formatStampDate());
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
  ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fillRect(tblX, 376, tblW, 38);
  ctx.strokeStyle = '#3b0a2a'; ctx.lineWidth = 1.8; ctx.strokeRect(tblX, 376, tblW, 38);
  ctx.textAlign = 'left'; ctx.fillStyle = '#111827'; ctx.font = 'bold 16px Arial';
  ctx.fillText('Module Name', tblX + 14, 401); ctx.fillText('Category', tblX + 490, 401);
  ctx.fillText('Status', tblX + 630, 401); ctx.fillText('Exam Date & Venue', tblX + 835, 401);
  const list = papers.length ? papers : [{ module_code: 'PENDING', module_name: 'No papers assigned yet', paper_type: 'NORMAL', exam_date: 'TBA', venue: 'TBA' }];
  list.slice(0, 6).forEach((p, idx) => {
    const y = 414 + idx * 36; ctx.strokeRect(tblX, y, tblW, 36); ctx.font = '15px Arial';
    ctx.fillText(((p.module_code ? p.module_code + ' - ' : '') + (p.module_name || '')).slice(0, 44), tblX + 14, y + 23);
    ctx.fillText('Core', tblX + 490, y + 23);
    ctx.fillText(p.paper_type === 'RETAKE' ? 'Retake' : 'Normal Progress', tblX + 630, y + 23);
    ctx.fillText((String(p.exam_date || '').split('T')[0] + ' (' + (p.venue || 'TBA') + ')').slice(0, 28), tblX + 835, y + 23);
  });
  const gTop = 414 + Math.min(list.length, 6) * 36 + 34;
  ctx.textAlign = 'center'; ctx.font = 'bold 19px Arial'; ctx.fillText('EXAMINATION GUIDELINES', 520, gTop);
  ctx.textAlign = 'left'; ctx.font = '14.5px Arial';
  GUIDELINES.forEach((line, idx) => ctx.fillText(line.slice(0, 96), 64, gTop + 28 + idx * 24));
  const qr = document.querySelector('.official-permit canvas');
  if (qr) {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(1030, gTop - 6, 176, 198);
    ctx.strokeStyle = '#3b0a2a'; ctx.strokeRect(1030, gTop - 6, 176, 198);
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
  const stampDate = formatStampDate();

  return (
    <div>
      <style>{`@media print { @page { size: A4 landscape; margin: 8mm; } html, body { visibility: hidden !important; background: #fff !important; } .official-permit, .official-permit * { visibility: visible !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; } .official-permit { position: fixed !important; left: 0 !important; top: 0 !important; width: 100% !important; min-width: 0 !important; max-width: 100% !important; box-sizing: border-box !important; margin: 0 !important; padding: 16px !important; box-shadow: none !important; } .no-print { display: none !important; } }`}</style>

      <div className="no-print" style={{ background: 'rgba(255,255,255,0.96)', padding: '22px', borderRadius: '8px', marginBottom: '22px', borderLeft: '6px solid ' + (eligible ? '#16a34a' : '#dc2626'), boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <h3 style={{ margin: 0, color: '#091342' }}>Student Academic &amp; Financial Clearance Details</h3>
          <span style={{ padding: '5px 12px', borderRadius: '20px', fontSize: '12px', fontWeight: 'bold', background: eligible ? '#dcfce7' : '#fee2e2', color: eligible ? '#14532d' : '#991b1b' }}>
            {s.permit_status === 2 ? 'SPECIAL OVERRIDE PERMIT' : eligible ? 'ELIGIBLE - CLEARED' : 'NOT ELIGIBLE / SUSPENDED'}
          </span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px', background: '#f8fafc', padding: '14px', borderRadius: '6px', border: '1px solid #cbd5e1', marginBottom: '14px', fontSize: '13.5px', lineHeight: '1.6' }}>
          <div><strong>Full Name:</strong> {s.full_name}</div>
          <div><strong>Registration No:</strong> {s.reg_no}</div>
          <div><strong>Faculty:</strong> {s.faculty_name}</div>
          <div><strong>Programme:</strong> {s.programme}</div>
          <div><strong>Course Duration:</strong> {s.course_duration || '3 Years'}</div>
          <div><strong>Year of Study:</strong> {s.year_of_study || 'Year 1'}</div>
          <div><strong>Trimester:</strong> {s.trimester || 'Trimester I'}</div>
          <div><strong>Academic Year:</strong> {s.academic_year || '2026/2027'}</div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px' }}>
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
          <div className="no-print" style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '16px' }}>
            <button onClick={() => window.print()} style={{ padding: '10px 20px', background: '#091342', color: '#fff', border: 'none', borderRadius: '5px', fontWeight: 'bold', cursor: 'pointer' }}>Print Official Permit</button>
            <button onClick={() => downloadPermitFile(s, papers)} style={{ padding: '10px 20px', background: '#15803d', color: '#fff', border: 'none', borderRadius: '5px', fontWeight: 'bold', cursor: 'pointer' }}>Save / Download Permit to Phone Storage</button>
          </div>
          <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', paddingBottom: '8px' }}>
            <div className="official-permit" style={{ background: 'linear-gradient(180deg, #fbdce9 0%, #f7cde0 100%)', border: '3px double #3b0a2a', borderRadius: '6px', padding: '22px 26px', minWidth: '820px', maxWidth: '940px', margin: '0 auto', position: 'relative', color: '#111827', fontFamily: 'Segoe UI, Arial, sans-serif', boxShadow: '0 6px 20px rgba(59,10,42,0.14)' }}>
              <img src="./seeta.logo.png" alt="" style={{ position: 'absolute', top: '54%', left: '46%', transform: 'translate(-50%, -50%)', width: '250px', opacity: 0.07, pointerEvents: 'none' }} />

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', position: 'relative', marginBottom: '10px' }}>
                <div style={{ width: '140px' }}>
                  <span style={{ display: 'inline-block', padding: '4px 10px', borderRadius: '4px', background: 'rgba(255,255,255,0.65)', border: '1px solid #3b0a2a', fontSize: '11px', fontWeight: 'bold', color: '#15803d' }}>
                    {s.permit_status === 2 ? 'SPECIAL OVERRIDE' : 'VERIFIED CLEARED'}
                  </span>
                </div>
                <div style={{ textAlign: 'center', flex: 1 }}>
                  <img src="./seeta.logo.png" alt="Seeta Logo" style={{ width: '68px', height: '64px', objectFit: 'contain', display: 'block', margin: '0 auto 4px' }} />
                  <div style={{ fontSize: '18px', fontWeight: '900', letterSpacing: '1px', color: '#1e1b2e' }}>SEETA UNIVERSITY</div>
                  <div style={{ fontSize: '16px', fontWeight: '800', letterSpacing: '0.6px', color: '#111827', marginTop: '2px' }}>MODULE ONE EXAMINATION PERMIT</div>
                </div>
                <div style={{ position: 'relative', width: '132px', flexShrink: 0, textAlign: 'right' }}>
                  {s.photo_url ? (
                    <img src={assetUrl(s.photo_url)} alt="Student" style={{ width: '108px', height: '122px', objectFit: 'cover', border: '2px solid #3b0a2a', borderRadius: '3px', background: '#fff' }} />
                  ) : (
                    <div style={{ width: '108px', height: '122px', marginLeft: 'auto', border: '2px solid #3b0a2a', borderRadius: '3px', background: 'rgba(255,255,255,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px', fontWeight: 'bold' }}>PASSPORT PHOTO</div>
                  )}
                  <div style={{ position: 'absolute', left: '-34px', bottom: '-14px', width: '104px', height: '104px', borderRadius: '50%', border: '2.5px solid rgba(136,19,55,0.78)', boxShadow: 'inset 0 0 0 3px rgba(249,216,230,0.4), inset 0 0 0 4.5px rgba(136,19,55,0.65)', transform: 'rotate(-10deg)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', color: 'rgba(136,19,55,0.88)', background: 'rgba(255,255,255,0.14)', pointerEvents: 'none', padding: '4px' }}>
                    <div style={{ fontSize: '8.5px', fontWeight: '900', letterSpacing: '0.5px' }}>SEETA UNIVERSITY</div>
                    <div style={{ fontSize: '9.5px', fontWeight: '900', borderTop: '1px solid rgba(136,19,55,0.6)', borderBottom: '1px solid rgba(136,19,55,0.6)', padding: '2px 3px', margin: '2px 0' }}>{stampDate}</div>
                    <div style={{ fontSize: '7px', fontWeight: '800' }}>P.O. BOX 412 MUKONO</div>
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr 1fr', gap: '6px 16px', fontSize: '13.5px', marginBottom: '10px', paddingTop: '4px' }}>
                <div><strong>Academic Year:</strong> {s.academic_year || '2026/2027'}</div>
                <div><strong>Trimester:</strong> {s.trimester || 'ONE'}</div>
                <div><strong>Year of Study:</strong> {s.year_of_study || 'TWO'}</div>
                <div style={{ gridColumn: '1 / 3' }}><strong>Faculty/School:</strong> {String(s.faculty_name || '').toUpperCase()}</div>
                <div><strong>Programme:</strong> {s.programme}</div>
              </div>

              <div style={{ borderTop: '1.5px solid rgba(59,10,42,0.35)', paddingTop: '8px', marginBottom: '12px' }}>
                <div style={{ fontWeight: '800', fontSize: '14px', marginBottom: '4px', color: '#1e1b2e' }}>Student Details</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1.3fr 0.6fr', gap: '8px 16px', fontSize: '14px' }}>
                  <div><strong>Full Name:</strong> {s.full_name}</div>
                  <div><strong>REG Number:</strong> {s.reg_no}</div>
                  <div><strong>Gender:</strong> {s.gender || 'M / F'}</div>
                </div>
              </div>

              <div style={{ textAlign: 'center', fontWeight: '900', fontSize: '14.5px', letterSpacing: '0.6px', marginBottom: '6px' }}>REGISTERED MODULES</div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', background: 'rgba(255,255,255,0.35)', marginBottom: '14px' }}>
                <thead>
                  <tr style={{ background: 'rgba(255,255,255,0.55)' }}>
                    <th style={{ padding: '7px 10px', border: '1.5px solid #3b0a2a', textAlign: 'left' }}>Module Name</th>
                    <th style={{ padding: '7px 10px', border: '1.5px solid #3b0a2a', textAlign: 'center', width: '110px' }}>Category</th>
                    <th style={{ padding: '7px 10px', border: '1.5px solid #3b0a2a', textAlign: 'center', width: '150px' }}>Status</th>
                    <th style={{ padding: '7px 10px', border: '1.5px solid #3b0a2a', textAlign: 'center', width: '210px' }}>Exam Date &amp; Venue</th>
                  </tr>
                </thead>
                <tbody>
                  {papers.map(p => (
                    <tr key={p.id || p.course_id || p.module_code}>
                      <td style={{ padding: '7px 10px', border: '1.5px solid #3b0a2a', fontWeight: '600' }}>{p.module_code ? `${p.module_code} - ` : ''}{p.module_name}</td>
                      <td style={{ padding: '7px 10px', border: '1.5px solid #3b0a2a', textAlign: 'center' }}>Core</td>
                      <td style={{ padding: '7px 10px', border: '1.5px solid #3b0a2a', textAlign: 'center', fontWeight: '600', color: p.paper_type === 'RETAKE' ? '#b91c1c' : '#111827' }}>{p.paper_type === 'RETAKE' ? 'Retake' : 'Normal Progress'}</td>
                      <td style={{ padding: '7px 10px', border: '1.5px solid #3b0a2a', textAlign: 'center', fontWeight: '600' }}>{String(p.exam_date || '').split('T')[0]} {p.exam_time ? `(${p.exam_time})` : ''} {p.venue ? `| ${p.venue}` : ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '18px' }}>
                <div style={{ flex: 1 }}>
                  <div style={{ textAlign: 'center', fontWeight: '900', fontSize: '14px', letterSpacing: '0.5px', marginBottom: '6px' }}>EXAMINATION GUIDELINES</div>
                  <div style={{ fontSize: '12.5px', lineHeight: '1.55' }}>
                    <div>1. This card must be presented to the invigilator upon request during each examination.</div>
                    <div>2. Entry into the examination hall is strictly prohibited without a valid Examination Permit.</div>
                    <div>3. Acceptable forms of identification include:
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '2px 10px', paddingLeft: '18px', margin: '2px 0' }}>
                        <span>a) Original University ID</span><span>c) National ID</span><span>e) Registration Card</span><span>b) Driving Permit</span><span>d) Passport</span>
                      </div>
                    </div>
                    <div>4. Candidates must report to the examination venue at least 30 minutes before the scheduled start time.</div>
                    <div>5. Mobile phones, tablets, iPads, and unauthorized materials are not permitted inside the examination hall.</div>
                    <div>6. All students are expected to comply fully with the University Examination Regulations.</div>
                  </div>
                </div>
                <div style={{ textAlign: 'center', flexShrink: 0, width: '132px', padding: '7px', background: '#ffffff', border: '2px solid #3b0a2a', borderRadius: '4px' }}>
                  <QRCodeCanvas value={s.reg_no} size={240} marginSize={2} level="M" style={{ width: '114px', height: '114px', display: 'block', margin: '0 auto' }} />
                  <div style={{ fontSize: '9.5px', color: '#1e1b2e', fontWeight: '800', marginTop: '4px' }}>{s.reg_no}</div>
                  <div style={{ fontSize: '8px', color: '#15803d', fontWeight: '700' }}>SCAN TO VERIFY</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}