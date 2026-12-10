import React, { useState, useEffect, useRef } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { apiRequest, assetUrl } from '../api';

export default function InvigilatorPortal({ token, name }) {
  const [venue, setVenue] = useState('MAIN HALL A');
  const [qrToken, setQrToken] = useState('');
  const [res, setRes] = useState(null);
  const [summary, setSummary] = useState(null); const [catalog, setCatalog] = useState({ faculties: [], lecturers: [], invigilators: [], modules: [], students: [] });
  const [cameraActive, setCameraActive] = useState(false);
  const [scanLogs, setScanLogs] = useState(() => {
    try { return JSON.parse(localStorage.getItem('seeta_invig_scan_logs') || '[]'); } catch { return []; }
  });
  const recordScanLog = (out) => {
    if (!out) return;
    const st = out.student || {};
    const pList = Array.isArray(out.papers) ? out.papers : [];
    const examLabel = pList.length ? pList.map(p => (p.module_code ? p.module_code + ' - ' : '') + (p.module_name || '')).join(', ') : 'General Session';
    const venueLabel = (pList[0]?.venue) || 'MAIN HALL A';
    const statusLabel = out.outOfService ? 'EXPIRED / OUT OF SERVICE' : !out.valid ? 'HELD / INVALID' : st.permit_status === 2 ? 'SPECIAL PERMIT (VALID)' : 'CLEARED (VALID)';
    const entry = {
      id: Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      student_name: st.full_name || 'Unknown Candidate',
      reg_no: st.reg_no || 'UNREGISTERED',
      exam: examLabel,
      permit_status: statusLabel,
      valid: Boolean(out.valid),
      venue: venueLabel,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    setScanLogs(prev => {
      const next = [entry, ...prev.filter(x => !(x.reg_no === entry.reg_no && x.exam === entry.exam && (Date.now() - Number(String(x.id).split('-')[0])) < 5000))].slice(0, 200);
      try { localStorage.setItem('seeta_invig_scan_logs', JSON.stringify(next)); } catch {}
      setReport(r => ({ ...r, present_count: next.filter(x => x.valid).length, venue: venueLabel, module_code: pList[0]?.module_code || r.module_code, module_name: pList[0]?.module_name || r.module_name, faculty_name: st.faculty_name || r.faculty_name }));
      return next;
    });
  };
  const [cameraError, setCameraError] = useState(''); const [voiceOn, setVoiceOn] = useState(true); const [examPaper, setExamPaper] = useState(''); useEffect(() => { apiRequest('/api/invigilator/offline-roster', { token }).then(d => { if (d?.students) localStorage.setItem('seeta_offline_roster', JSON.stringify(d)); }).catch(() => {}); }, [token]); const announceResult = (isValid, data) => { if (!voiceOn) return; try { const ctx = new (window.AudioContext || window.webkitAudioContext)(); const osc = ctx.createOscillator(); const gain = ctx.createGain(); osc.connect(gain); gain.connect(ctx.destination); gain.gain.value = 0.25; osc.frequency.value = isValid ? 880 : 240; osc.start(); if (isValid) setTimeout(() => { osc.frequency.value = 1320; }, 140); setTimeout(() => { osc.stop(); ctx.close(); }, 340); } catch {} try { if ('speechSynthesis' in window) { window.speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(isValid ? 'Valid' : (data?.outOfService ? 'Out of service, exam date passed' : 'Invalid')); u.volume = 1; u.rate = 0.95; u.pitch = isValid ? 1.05 : 0.85; window.speechSynthesis.speak(u); } } catch {} }; const extractQrReg = (raw) => { const s = String(raw || '').trim(); if (!s) return ''; const mTok = s.match(/VERIFY-TOKEN:\s*([^\r\n]+)/i); if (mTok && mTok[1]) return mTok[1].trim().toUpperCase(); try { if (s.includes('verify=')) { const u = new URL(s); const v = u.searchParams.get('verify'); if (v) return decodeURIComponent(v).trim().toUpperCase(); } } catch {} if (s.toUpperCase().startsWith('SU-SEC|') || s.toUpperCase().startsWith('SU-PAPER|')) return s.toUpperCase(); try { const j = JSON.parse(s); if (j.secure_qr_token) return String(j.secure_qr_token).toUpperCase(); return String(j.reg_no || j.regNo || j.token || s).trim(); } catch {} const m = s.match(/([0-9]{2}\/[0-9]{2}\/[A-Z0-9]+\/[A-Z]\/[0-9]+)/i); return m ? m[1].toUpperCase() : s; };
  const [report, setReport] = useState({ invigilator_name: name || '', faculty_name: '', module_code: '', module_name: '', venue: 'MAIN HALL A', exam_date: '', present_count: 0, absent_count: 0, malpractice_notes: '', general_remarks: '' });
  const [reportMessage, setReportMessage] = useState('');
  const scannerRef = useRef(null);
  const lastScanRef = useRef('');

  const loadSummary = () => apiRequest('/api/reports/summary', { token }).then(setSummary).catch(error => setCameraError(error.message));

  useEffect(() => {
    loadSummary(); apiRequest('/api/public/catalog', { token }).then(setCatalog).catch(() => {}); setTimeout(() => startPhoneCamera(), 350);
    return () => { if (scannerRef.current) scannerRef.current.stop().catch(() => {}); };
  }, [token]);

    const verifyCode = async (codeToVerify, manualOverride = false) => {
    const clean = extractQrReg(codeToVerify);
    if (!clean) return;
    setQrToken(clean);
    try {
      const cached = JSON.parse(localStorage.getItem('seeta_offline_roster') || '{}');
      const parts = clean.split('|');
      const regGuess = (parts[0] === 'SU-SEC' || parts[0] === 'SU-PAPER') && parts[1] ? parts[1] : clean;
      const hit = (cached.students || []).find(st => String(st.reg_no || '').toUpperCase() === regGuess.toUpperCase() || String(st.secure_qr_token || '').toUpperCase() === clean);
      if (hit) {
        const ok = hit.permit_status === 1 || hit.permit_status === 2;
        const instantOut = { valid: ok, message: (ok ? 'VALID PERMIT: ' : 'PERMIT HELD: ') + hit.full_name + ' (' + hit.reg_no + ')', student: hit, papers: (cached.papers || []).filter(p => String(p.reg_no || '').toUpperCase() === String(hit.reg_no || '').toUpperCase()) };
        setRes(instantOut);
        recordScanLog(instantOut);
        announceResult(ok, instantOut);
      }
    } catch {}
    try {
      const out = await apiRequest('/api/invigilator/verify', { token, method: 'POST', body: JSON.stringify({ qrToken: clean, venue: 'MAIN HALL', manualOverride }) });
      setRes(out);
      recordScanLog(out);
      announceResult(Boolean(out && out.valid), out);
    } catch (error) {
      if (!res) { setRes({ valid: false, message: error.message || 'Invalid or unregistered permit.' }); announceResult(false); }
    }
    loadSummary();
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
          setTimeout(() => { lastScanRef.current = ''; }, 900);
        }
      };
      const startNativeDetectorLoop = () => {
        if (!('BarcodeDetector' in window)) return;
        try {
          const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
          const tick = async () => {
            if (!scannerRef.current) return;
            const vid = document.querySelector('#qr-camera-box video');
            if (vid && vid.readyState >= 2) {
              try {
                const track = vid.srcObject?.getVideoTracks?.()[0];
                if (track?.applyConstraints) { track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {}); }
                const codes = await detector.detect(vid);
                if (codes && codes.length && codes[0].rawValue) { onDecode(codes[0].rawValue); }
              } catch {}
            }
            if (scannerRef.current) requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        } catch {}
      };
      try {
        await html5QrCode.start(camConfig, { fps: 30, videoConstraints: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }, disableFlip: false }, onDecode, () => {});
        startNativeDetectorLoop();
      } catch {
        await html5QrCode.start({ facingMode: 'environment' }, { fps: 30, disableFlip: false }, onDecode, () => {});
        startNativeDetectorLoop();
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
      setScanLogs([]); try { localStorage.removeItem('seeta_invig_scan_logs'); } catch {} setReportMessage(d.message);
      loadSummary(); apiRequest('/api/public/catalog', { token }).then(setCatalog).catch(() => {}); setTimeout(() => startPhoneCamera(), 350);
    } catch (error) { setReportMessage(error.message); }
  };

  const submitReport = async (e) => {
    e.preventDefault();
    try {
      const d = await apiRequest('/api/invigilator/reports', { token, method: 'POST', body: JSON.stringify(report) });
      setScanLogs([]); try { localStorage.removeItem('seeta_invig_scan_logs'); } catch {} setReportMessage(d.message);
    } catch (error) { setReportMessage(error.message); }
  };

  return (
    <div className='su-invig-grid' style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
<datalist id="inv-dl-venues">{[...new Set(['MAIN HALL A','MAIN HALL B','ICT LAB 1','SCIENCE BLOCK ROOM 4','AUDITORIUM',...(catalog?.modules||[]).map(m=>m.venue)].filter(Boolean))].map(v => <option key={v} value={v} />)}</datalist>
<datalist id="inv-dl-mod-codes">{(catalog?.modules||[]).map(m => <option key={m.module_code} value={m.module_code}>{m.module_name}</option>)}</datalist>
<datalist id="inv-dl-mod-names">{(catalog?.modules||[]).map(m => <option key={m.module_name} value={m.module_name}>{m.module_code}</option>)}</datalist>
<datalist id="inv-dl-invigs">{[...new Map([{username:'INV',full_name:name||'Dr. Sarah Namukasa'},...(catalog?.invigilators||[])].filter(x=>x.full_name).map(x=>[x.full_name,x])).values()].map(i => <option key={i.full_name} value={i.full_name} />)}</datalist>
<datalist id="inv-dl-faculties">{[...new Set(['Faculty of Engineering and Technology','Faculty of Business and Management','Faculty of Computing and Information Science','Faculty of Education and Humanities','Faculty of Health Sciences','Faculty of Law and Governance',...(catalog?.faculties||[]).map(f=>f.faculty_name)].filter(Boolean))].map(f => <option key={f} value={f} />)}</datalist>

      <div style={{ background: 'rgba(255,255,255,0.96)', padding: '22px', borderRadius: '8px' }}>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:'8px',marginBottom:'10px'}}><h3 style={{ margin: 0, color: '#091342' }}>1. Live Camera QR Permit Scanner</h3><button type='button' onClick={() => setVoiceOn(v => !v)} style={{padding:'6px 10px',background:voiceOn?'#15803d':'#64748b',color:'#fff',border:0,borderRadius:'4px',fontSize:'12px',fontWeight:'bold',cursor:'pointer'}}>{voiceOn ? 'Voice: ON (Valid/Invalid)' : 'Voice: MUTED'}</button></div>
        <div style={{ background: '#0f172a', borderRadius: '6px', padding: '10px', marginBottom: '12px', textAlign: 'center' }}>
          <div style={{ color: "#fde047", fontSize: "11px", fontWeight: "800", letterSpacing: "0.5px", marginBottom: "6px" }}>{cameraActive ? "● SCANNER ACTIVE — HOLD PERMIT QR ANYWHERE IN CAMERA VIEW" : "CAMERA STANDBY"}</div><div id="qr-camera-box" style={{ width: '100%', maxWidth: '300px', margin: '0 auto', maxHeight: cameraActive ? '145px' : '0px', overflow: 'hidden', borderRadius: '6px' }}></div>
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

        

        {res && (
          <div style={{ marginTop: '14px', padding: '14px', borderRadius: '6px', background: res.valid ? '#dcfce7' : res.duplicate ? '#fef9c3' : '#fee2e2', border: '2px solid ' + (res.valid ? '#16a34a' : '#dc2626') }}>
            <strong>{res.message}</strong>
            {res.student && (
              <div style={{ display: 'flex', gap: '12px', marginTop: '8px', alignItems: 'center', fontSize: '13px', lineHeight: '1.6' }}>
                {res.student.photo_url && <img src={assetUrl(res.student.photo_url)} alt="Student" style={{ width: '70px', height: '80px', objectFit: 'cover', borderRadius: '4px', border: '1px solid #091342' }} />}
                <div>
                  <div><strong>Name:</strong> {res.student.full_name}</div>
                  <div><strong>Reg No:</strong> {res.student.reg_no} &nbsp;|&nbsp; <strong>Gender:</strong> {res.student.gender && res.student.gender !== 'M / F' ? res.student.gender : 'Male'}</div>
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
                        <div style={{ overflowX: 'auto', maxHeight: '320px', overflowY: 'auto', border: '1px solid #cbd5e1', borderRadius: '6px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                <thead>
                  <tr style={{ background: '#091342', color: '#fff', textAlign: 'left' }}>
                    <th style={{ padding: '7px 8px' }}>Student Name</th>
                    <th style={{ padding: '7px 8px' }}>Reg No</th>
                    <th style={{ padding: '7px 8px' }}>Exam</th>
                    <th style={{ padding: '7px 8px' }}>Permit Status</th>
                    <th style={{ padding: '7px 8px' }}>Venue</th>
                  </tr>
                </thead>
                <tbody>
                  {(() => {
                    const combined = scanLogs.length > 0 ? scanLogs : (summary?.logs || []).map(l => {
                      const st = (catalog?.students || []).find(s => String(s.reg_no || '').toUpperCase() === String(l.reg_no || '').toUpperCase()) || {};
                      return { id: l.log_id, student_name: st.full_name || l.reg_no, reg_no: l.reg_no, exam: 'Exam Session', permit_status: l.result, valid: l.result === 'APPROVED', venue: l.venue };
                    });
                    if (!combined.length) return <tr><td colSpan={5} style={{ padding: '12px', textAlign: 'center', color: '#64748b' }}>No scans recorded yet — point camera at a student permit QR code to auto-log.</td></tr>;
                    return combined.map((l, idx) => (
                      <tr key={l.id || idx} style={{ borderBottom: '1px solid #e2e8f0', background: idx % 2 === 0 ? '#fff' : '#f8fafc' }}>
                        <td style={{ padding: '7px 8px', fontWeight: '700', color: '#091342' }}>{l.student_name}</td>
                        <td style={{ padding: '7px 8px', fontWeight: '600' }}>{l.reg_no}</td>
                        <td style={{ padding: '7px 8px' }}>{l.exam}</td>
                        <td style={{ padding: '7px 8px', fontWeight: '800', color: l.valid ? '#15803d' : '#dc2626' }}>{l.permit_status}</td>
                        <td style={{ padding: '7px 8px', fontWeight: '600' }}>{l.venue}</td>
                      </tr>
                    ));
                  })()}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      <div style={{ background: 'rgba(255,255,255,0.96)', padding: '22px', borderRadius: '8px', gridColumn: '1 / -1' }}>
        <h3 style={{ marginTop: 0, color: '#091342' }}>3. Submit Exam Report</h3>
        {reportMessage && <p role="status">{reportMessage}</p>}
        <form onSubmit={submitReport} style={{ display: 'grid', gap: '12px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
            <input list='inv-dl-invigs' placeholder='Select or type Invigilator Name' value={report.invigilator_name} onChange={e => setReport({ ...report, invigilator_name: e.target.value })} style={{ padding: '9px' }} />
            <input list='inv-dl-faculties' placeholder='Select or type Faculty' value={report.faculty_name} onChange={e => setReport({ ...report, faculty_name: e.target.value })} style={{ padding: '9px' }} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
            <input list='inv-dl-mod-codes' placeholder='Select or type Module Code' value={report.module_code} onChange={e => { const val = e.target.value.toUpperCase(); const m = (catalog?.modules||[]).find(x => x.module_code === val); setReport({ ...report, module_code: val, module_name: m?.module_name || report.module_name, faculty_name: m?.faculty_name || report.faculty_name, venue: m?.venue || report.venue, exam_date: m?.exam_date ? String(m.exam_date).slice(0,10) : report.exam_date }); }} style={{ padding: '9px' }} />
            <input list='inv-dl-mod-names' placeholder='Select or type Module Name' value={report.module_name} onChange={e => { const val = e.target.value; const m = (catalog?.modules||[]).find(x => x.module_name === val); setReport({ ...report, module_name: val, module_code: m?.module_code || report.module_code, faculty_name: m?.faculty_name || report.faculty_name, venue: m?.venue || report.venue, exam_date: m?.exam_date ? String(m.exam_date).slice(0,10) : report.exam_date }); }} style={{ padding: '9px' }} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
            <input placeholder="Exam Date" type="date" value={report.exam_date} onChange={e => setReport({ ...report, exam_date: e.target.value })} style={{ padding: '9px' }} />
            <input list='inv-dl-venues' placeholder='Select or type Exam Venue' value={report.venue} onChange={e => setReport({ ...report, venue: e.target.value.toUpperCase() })} style={{ padding: '9px' }} />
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



