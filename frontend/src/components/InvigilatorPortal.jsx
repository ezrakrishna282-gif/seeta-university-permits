import React, { useState, useEffect, useRef } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { apiRequest, assetUrl } from '../api';

export default function InvigilatorPortal({ token, name }) {
  const [venue, setVenue] = useState('MAIN HALL A');
  const [qrToken, setQrToken] = useState('');
  const [res, setRes] = useState(null);
  const [summary, setSummary] = useState(null); const [catalog, setCatalog] = useState({ faculties: [], lecturers: [], invigilators: [], modules: [], students: [] });
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState(''); const [voiceOn, setVoiceOn] = useState(true); const [examPaper, setExamPaper] = useState(''); useEffect(() => { apiRequest('/api/invigilator/offline-roster', { token }).then(d => { if (d?.students) localStorage.setItem('seeta_offline_roster', JSON.stringify(d)); }).catch(() => {}); }, [token]); const [examPaper, setExamPaper] = useState(''); useEffect(() => { apiRequest('/api/invigilator/offline-roster', { token }).then(d => { if (d?.students) localStorage.setItem('seeta_offline_roster', JSON.stringify(d)); }).catch(() => {}); }, [token]); const announceResult = (isValid) => { if (!voiceOn) return; try { const ctx = new (window.AudioContext || window.webkitAudioContext)(); const osc = ctx.createOscillator(); const gain = ctx.createGain(); osc.connect(gain); gain.connect(ctx.destination); gain.gain.value = 0.25; osc.frequency.value = isValid ? 880 : 240; osc.start(); if (isValid) setTimeout(() => { osc.frequency.value = 1320; }, 140); setTimeout(() => { osc.stop(); ctx.close(); }, 340); } catch {} try { if ('speechSynthesis' in window) { window.speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(isValid ? 'Valid' : 'Invalid'); u.volume = 1; u.rate = 0.95; u.pitch = isValid ? 1.05 : 0.85; window.speechSynthesis.speak(u); } } catch {} }; const extractQrReg = (raw) => { const s = String(raw || '').trim(); if (!s) return ''; if (s.toUpperCase().startsWith('SU-SEC|')) return s.toUpperCase(); try { const j = JSON.parse(s); if (j.secure_qr_token) return String(j.secure_qr_token).toUpperCase(); return String(j.reg_no || j.regNo || j.token || s).trim(); } catch {} const m = s.match(/([0-9]{2}\/[0-9]{2}\/[A-Z0-9]+\/[A-Z]\/[0-9]+)/i); return m ? m[1].toUpperCase() : s; };
  const [report, setReport] = useState({ invigilator_name: name || '', faculty_name: '', module_code: '', module_name: '', venue: 'MAIN HALL A', exam_date: '', present_count: 0, absent_count: 0, malpractice_notes: '', general_remarks: '' });
  const [reportMessage, setReportMessage] = useState('');
  const scannerRef = useRef(null);
  const lastScanRef = useRef('');

  const loadSummary = () => apiRequest('/api/reports/summary', { token }).then(setSummary).catch(error => setCameraError(error.message));

  useEffect(() => {
    loadSummary(); apiRequest('/api/public/catalog', { token }).then(setCatalog).catch(() => {});
    return () => { if (scannerRef.current) scannerRef.current.stop().catch(() => {}); };
  }, [token]);

  const verifyCode = async (codeToVerify, manualOverride = false) => {
    const clean = extractQrReg(codeToVerify);
    if (!clean) return;
    setQrToken(clean);
    try {
      const out = await apiRequest('/api/invigilator/verify', { token, method: 'POST', body: JSON.stringify({ qrToken: clean, venue: examPaper ? venue + ' [' + examPaper + ']' : venue, moduleCode: examPaper, manualOverride }) });
      setRes(out);
      announceResult(Boolean(out && out.valid));
    } catch (error) {
      try { const cached = JSON.parse(localStorage.getItem('seeta_offline_roster') || '{}'); const hit = (cached.students || []).find(st => st.secure_qr_token === clean || (manualOverride && st.reg_no === clean.toUpperCase())); if (hit) { const ok = hit.permit_status === 1 || hit.permit_status === 2; setRes({ valid: ok, message: (ok ? 'OFFLINE VERIFIED: ' : 'OFFLINE HELD: ') + hit.security_serial, student: hit, papers: (cached.papers || []).filter(p => p.reg_no === hit.reg_no) }); announceResult(ok); } else { setRes({ valid: false, message: error.message }); announceResult(false); } } catch { setRes({ valid: false, message: error.message }); announceResult(false); }
    }
    loadSummary(); apiRequest('/api/public/catalog', { token }).then(setCatalog).catch(() => {});
  };

  const scanImageFile = async (e) => { const file = e.target.files?.[0]; if (!file) return; setCameraError(''); try { const qr = new Html5Qrcode('qr-file-reader'); const decoded = await qr.scanFile(file, true); setQrToken(decoded); await verifyCode(decoded); } catch (err) { setCameraError('Could not read QR code from photo. Ensure QR code is clear and well-lit.'); } e.target.value = ''; };
  const startPhoneCamera = async () => {
    setCameraError('');
    try {
      if (scannerRef.current) { await scannerRef.current.stop().catch(() => {}); scannerRef.current = null; }
      setCameraActive(true);
      await new Promise(r => setTimeout(r, 150));
      const html5QrCode = new Html5Qrcode('qr-camera-box', { experimentalFeatures: { useBarCodeDetectorIfSupported: true }, verbose: false });
      scannerRef.current = html5QrCode;
      let camConfig = { facingMode: 'environment' };
      try { const cams = await Html5Qrcode.getCameras(); if (cams && cams.length) { const back = cams.find(c => /back|rear|environment/i.test(c.label)); camConfig = back ? back.id : cams[cams.length - 1].id; } } catch {}
      const onDecode = (decodedText) => {
        if (decodedText && decodedText !== lastScanRef.current) {
          lastScanRef.current = decodedText;
          setQrToken(decodedText);
          verifyCode(decodedText);
          setTimeout(() => { lastScanRef.current = ''; }, 3500);
        }
      };
      try {
        await html5QrCode.start(camConfig, { fps: 12, qrbox: { width: 230, height: 230 } }, onDecode, () => {});
      } catch {
        await html5QrCode.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 220, height: 220 } }, onDecode, () => {});
      }
    } catch (err) {
      setCameraActive(false);
      setCameraError('Live camera blocked (' + (err?.message || 'Permission denied') + '). Enable Camera permission in Android App Settings or use Scan QR Photo below.');
    }
  };

  const stopPhoneCamera = async () => {
    if (scannerRef.current) {
      await scannerRef.current.stop().catch(() => {});
      scannerRef.current = null;
    }
    setCameraActive(false);
  };

  const resetSession = async () => {
    if (!window.confirm('Start a new session and clear scan attendance for all students?')) return;
    try {
      const d = await apiRequest('/api/invigilator/reset-session', { token, method: 'POST' });
      setReportMessage(d.message);
      loadSummary(); apiRequest('/api/public/catalog', { token }).then(setCatalog).catch(() => {});
    } catch (error) { setReportMessage(error.message); }
  };

  const submitReport = async (e) => {
    e.preventDefault();
    try {
      const d = await apiRequest('/api/invigilator/reports', { token, method: 'POST', body: JSON.stringify(report) });
      setReportMessage(d.message);
    } catch (error) { setReportMessage(error.message); }
  };

  return (
    <div className='su-invig-grid' style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
      <div style={{ background: 'rgba(255,255,255,0.96)', padding: '22px', borderRadius: '8px' }}>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:'8px',marginBottom:'10px'}}><h3 style={{ margin: 0, color: '#091342' }}>1. Live Camera QR Permit Scanner</h3><button type='button' onClick={() => setVoiceOn(v => !v)} style={{padding:'6px 10px',background:voiceOn?'#15803d':'#64748b',color:'#fff',border:0,borderRadius:'4px',fontSize:'12px',fontWeight:'bold',cursor:'pointer'}}>{voiceOn ? 'Voice: ON (Valid/Invalid)' : 'Voice: MUTED'}</button></div>
        <div style={{ marginBottom: '12px' }}>
          <label style={{ fontSize: '12px', fontWeight: 'bold', display: 'block', marginBottom: '4px' }}>Exam Paper / Module (Per-Session Anti-Passback):</label><input placeholder='Optional Module Code (e.g. BCS2104)' value={examPaper} onChange={e => setExamPaper(e.target.value.toUpperCase())} style={{ width: '100%', padding: '8px', marginBottom: '8px', boxSizing: 'border-box' }} /><label style={{ fontSize: '12px', fontWeight: 'bold', display: 'block', marginBottom: '4px' }}>Exam Paper / Module (Per-Session Anti-Passback):</label><input placeholder='Optional Module Code (e.g. BCS2104)' value={examPaper} onChange={e => setExamPaper(e.target.value.toUpperCase())} style={{ width: '100%', padding: '8px', marginBottom: '8px', boxSizing: 'border-box' }} /><label style={{ fontSize: '12px', fontWeight: 'bold', display: 'block', marginBottom: '4px' }}>Exam Venue:</label>
          <select value={venue} onChange={e => { if (e.target.value === '__NEW_V__') { const v = prompt('Enter New Exam Venue:'); if (v) setVenue(v.toUpperCase()); } else setVenue(e.target.value); }} style={{ width: '100%', padding: '9px', boxSizing: 'border-box' }}>{['MAIN HALL A','MAIN HALL B','ICT LAB 1','SCIENCE BLOCK ROOM 4','AUDITORIUM', ...(venue && !['MAIN HALL A','MAIN HALL B','ICT LAB 1','SCIENCE BLOCK ROOM 4','AUDITORIUM'].includes(venue) ? [venue] : [])].map(v => <option key={v} value={v}>{v}</option>)}<option value='__NEW_V__'>+ Type New Venue...</option></select>
        </div>

        <div style={{ background: '#0f172a', borderRadius: '6px', padding: '10px', marginBottom: '12px', textAlign: 'center' }}>
          <div id="qr-camera-box" style={{ width: '100%', minHeight: cameraActive ? '240px' : '0px' }}></div>
          {!cameraActive ? (
            <button type="button" onClick={startPhoneCamera} style={{ padding: '10px 18px', background: '#16a34a', color: '#fff', border: 'none', borderRadius: '5px', fontWeight: 'bold', cursor: 'pointer' }}>
              Start Phone / Laptop Camera Scanner
            </button>
          ) : (
            <button type="button" onClick={stopPhoneCamera} style={{ marginTop: '8px', padding: '8px 16px', background: '#dc2626', color: '#fff', border: 'none', borderRadius: '5px', fontWeight: 'bold', cursor: 'pointer' }}>
              Stop Camera
            </button>
          )}
          {cameraError && <div style={{ color: '#fca5a5', fontSize: '12px', marginTop: '8px' }}>{cameraError}</div>}
        </div>

        <form onSubmit={(e) => { e.preventDefault(); verifyCode(qrToken, true); }} style={{ display: 'flex', gap: '8px' }}>
          <select value={qrToken} onChange={e => { setQrToken(e.target.value); if (e.target.value) verifyCode(e.target.value); }} style={{ maxWidth: '170px', padding: '9px' }}><option value=''>Select Student...</option>{catalog.students.map(st => <option key={st.reg_no} value={st.reg_no}>{st.reg_no} - {st.full_name}</option>)}</select><input placeholder="Or enter Reg No manually" value={qrToken} onChange={e => setQrToken(e.target.value)} style={{ flex: 1, padding: '9px' }} />
          <button type="submit" style={{ padding: '9px 16px', background: '#091342', color: '#fff', border: 'none', borderRadius: '4px', fontWeight: 'bold', cursor: 'pointer' }}>Verify</button>
        </form>

        {res && (
          <div style={{ marginTop: '14px', padding: '14px', borderRadius: '6px', background: res.valid ? '#dcfce7' : res.duplicate ? '#fef9c3' : '#fee2e2', border: '2px solid ' + (res.valid ? '#16a34a' : '#dc2626') }}>
            <strong>{res.message}</strong>
            {res.student && (
              <div style={{ display: 'flex', gap: '12px', marginTop: '8px', alignItems: 'center', fontSize: '13px', lineHeight: '1.6' }}>
                {res.student.photo_url && <img src={assetUrl(res.student.photo_url)} alt="Student" style={{ width: '70px', height: '80px', objectFit: 'cover', borderRadius: '4px', border: '1px solid #091342' }} />}
                <div>
                  <div><strong>Name:</strong> {res.student.full_name}</div>
                  <div><strong>Reg No:</strong> {res.student.reg_no}</div>
                  <div><strong>Programme:</strong> {res.student.programme}</div>
                  <div style={{background:'#091342',color:'#fde047',padding:'3px 8px',borderRadius:'4px',display:'inline-block',marginBottom:'4px'}}><strong>SECRET REGISTRY CODE:</strong> {res.student.security_serial}</div><div><strong>Status:</strong> {res.student.permit_status === 2 ? 'SPECIAL PERMIT' : 'CLEARED'}</div>
                  {res.papers?.map(paper => <div key={paper.id}><strong>{paper.module_code}:</strong> {paper.module_name} / {paper.venue} / {paper.exam_time}</div>)}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div style={{ background: 'rgba(255,255,255,0.96)', padding: '22px', borderRadius: '8px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <h3 style={{ margin: 0, color: '#091342' }}>2. Exam Permit Report & Logs</h3>
          <button onClick={resetSession} style={{ padding: '6px 10px', background: '#b59a3a', color: '#091342', border: 'none', borderRadius: '4px', fontSize: '12px', fontWeight: 'bold', cursor: 'pointer' }}>New Exam Session</button>
        </div>
        {summary && (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '14px', fontSize: '13px' }}>
              <div style={{ background: '#f8fafc', padding: '10px', borderRadius: '4px' }}>Total Students: <strong>{summary.totalStudents}</strong></div>
              <div style={{ background: '#dcfce7', padding: '10px', borderRadius: '4px' }}>Eligible Permits: <strong>{summary.eligible}</strong></div>
              <div style={{ background: '#fef9c3', padding: '10px', borderRadius: '4px' }}>Special Permits: <strong>{summary.overrides}</strong></div>
              <div style={{ background: '#fee2e2', padding: '10px', borderRadius: '4px' }}>Suspended/Unissued: <strong>{summary.suspended}</strong></div>
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
              <thead><tr style={{ background: '#f8f5e6' }}><th style={{ padding: '6px', border: '1px solid #ddd' }}>Reg No</th><th style={{ padding: '6px', border: '1px solid #ddd' }}>Result</th><th style={{ padding: '6px', border: '1px solid #ddd' }}>Venue</th></tr></thead>
              <tbody>{summary.logs.map(l => <tr key={l.log_id}><td style={{ padding: '6px', border: '1px solid #ddd' }}>{l.reg_no}</td><td style={{ padding: '6px', border: '1px solid #ddd', fontWeight: 'bold', color: l.result === 'APPROVED' ? '#15803d' : '#dc2626' }}>{l.result}</td><td style={{ padding: '6px', border: '1px solid #ddd' }}>{l.venue}</td></tr>)}</tbody>
            </table>
          </>
        )}
      </div>

      <div style={{ background: 'rgba(255,255,255,0.96)', padding: '22px', borderRadius: '8px', gridColumn: '1 / -1' }}>
        <h3 style={{ marginTop: 0, color: '#091342' }}>3. Submit Exam Report</h3>
        {reportMessage && <p role="status">{reportMessage}</p>}
        <form onSubmit={submitReport} style={{ display: 'grid', gap: '12px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
            <select value={report.invigilator_name} onChange={e => { if (e.target.value === '__NEW__') { const n = prompt('Enter Invigilator Name:'); if (n) setReport({ ...report, invigilator_name: n }); } else setReport({ ...report, invigilator_name: e.target.value }); }} style={{ padding: '9px' }}><option value=''>Select Invigilator</option>{[...new Map([{username:'INV',full_name:name||'Dr. Sarah Namukasa'},...catalog.invigilators].filter(x=>x.full_name).map(x=>[x.full_name,x])).values()].map(i => <option key={i.full_name} value={i.full_name}>{i.full_name}</option>)}<option value='__NEW__'>+ Type New Invigilator...</option></select>
            <select value={report.faculty_name} onChange={e => { if (e.target.value === '__NEW__') { const f = prompt('Enter Faculty Name:'); if (f) setReport({ ...report, faculty_name: f }); } else setReport({ ...report, faculty_name: e.target.value }); }} style={{ padding: '9px' }}><option value=''>Select Faculty</option>{[...new Set(['Faculty of Engineering and Technology','Faculty of Business and Management','Faculty of Computing and Information Science','Faculty of Education and Humanities','Faculty of Health Sciences','Faculty of Law and Governance',...catalog.faculties.map(f=>f.faculty_name)].filter(Boolean))].map(f => <option key={f} value={f}>{f}</option>)}<option value='__NEW__'>+ Type New Faculty...</option></select>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
            <select value={report.module_code} onChange={e => { if (e.target.value === '__NEW__') { const c = prompt('Enter Module Code:'); if (c) setReport({ ...report, module_code: c.toUpperCase() }); } else { const m = catalog.modules.find(x => x.module_code === e.target.value); setReport({ ...report, module_code: e.target.value, module_name: m?.module_name || report.module_name, faculty_name: m?.faculty_name || report.faculty_name, venue: m?.venue || report.venue, exam_date: m?.exam_date ? String(m.exam_date).slice(0,10) : report.exam_date }); } }} style={{ padding: '9px' }}><option value=''>Select Module Code</option>{catalog.modules.map(m => <option key={m.module_code} value={m.module_code}>{m.module_code} - {m.module_name}</option>)}<option value='__NEW__'>+ Type New Module Code...</option></select>
            <select value={report.module_name} onChange={e => { if (e.target.value === '__NEW__') { const n = prompt('Enter Module Name:'); if (n) setReport({ ...report, module_name: n }); } else { const m = catalog.modules.find(x => x.module_name === e.target.value); setReport({ ...report, module_name: e.target.value, module_code: m?.module_code || report.module_code, faculty_name: m?.faculty_name || report.faculty_name, venue: m?.venue || report.venue, exam_date: m?.exam_date ? String(m.exam_date).slice(0,10) : report.exam_date }); } }} style={{ padding: '9px' }}><option value=''>Select Module Name</option>{catalog.modules.map(m => <option key={m.module_name} value={m.module_name}>{m.module_name} ({m.module_code})</option>)}<option value='__NEW__'>+ Type New Module Name...</option></select>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
            <input placeholder="Exam Date" type="date" value={report.exam_date} onChange={e => setReport({ ...report, exam_date: e.target.value })} style={{ padding: '9px' }} />
            <select value={report.venue} onChange={e => { if (e.target.value === '__NEW__') { const v = prompt('Enter Exam Venue:'); if (v) setReport({ ...report, venue: v.toUpperCase() }); } else setReport({ ...report, venue: e.target.value }); }} style={{ padding: '9px' }}><option value=''>Select Exam Venue</option>{[...new Set(['MAIN HALL A','MAIN HALL B','ICT LAB 1','SCIENCE BLOCK ROOM 4','AUDITORIUM',...catalog.modules.map(m=>m.venue)].filter(Boolean))].map(v => <option key={v} value={v}>{v}</option>)}<option value='__NEW__'>+ Type New Venue...</option></select>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
            <input placeholder="Present Count" type="number" value={report.present_count} onChange={e => setReport({ ...report, present_count: e.target.value })} style={{ padding: '9px' }} />
            <input placeholder="Absent Count" type="number" value={report.absent_count} onChange={e => setReport({ ...report, absent_count: e.target.value })} style={{ padding: '9px' }} />
          </div>
          <div style={{ display: 'grid', gap: '12px' }}>
            <textarea placeholder="Malpractice Notes" value={report.malpractice_notes} onChange={e => setReport({ ...report, malpractice_notes: e.target.value })} style={{ padding: '9px', minHeight: '60px' }} />
            <textarea placeholder="General Remarks" value={report.general_remarks} onChange={e => setReport({ ...report, general_remarks: e.target.value })} style={{ padding: '9px', minHeight: '60px' }} />
          </div>
          <button type="submit" style={{ padding: '10px 18px', background: '#091342', color: '#fff', border: 'none', borderRadius: '5px', fontWeight: 'bold', cursor: 'pointer' }}>
            Submit Report
          </button>
        </form>
      </div>
    </div>
  );
}



