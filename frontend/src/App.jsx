import React, { useEffect, useState } from 'react';
import StudentPortal from './components/StudentPortal';
import AdminDashboard from './components/AdminDashboard';
import InvigilatorPortal from './components/InvigilatorPortal';
import { apiRequest, assetUrl } from './api';

export default function App() { const [showSplash, setShowSplash] = React.useState(true); React.useEffect(() => { const t = setTimeout(() => setShowSplash(false), 400); return () => clearTimeout(t); }, []);
  const [auth, setAuth] = useState(null);
const speakPublicVerify = (d) => {
  try {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const text = d?.valid
        ? (d.eligible ? `Valid permit for ${d.student?.full_name || 'student'}` : `Permit held for ${d.student?.full_name || 'student'}`)
        : (d?.outOfService ? 'Out of service, exam date has passed' : 'Invalid permit');
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
    }
  } catch {}
};
const [publicVerify, setPublicVerify] = useState(null);
useEffect(() => {
  const params = new URLSearchParams(window.location.search);
  const vTok = params.get('verify');
  if (vTok) {
    setPublicVerify({ loading: true });
    apiRequest('/api/public/verify-permit?token=' + encodeURIComponent(vTok))
      .then(d => setPublicVerify(d))
      .catch(e => setPublicVerify({ valid: false, error: e.message || 'Invalid or forged permit QR code.' }));
  }
}, []);
  const [panel, setPanel] = useState('STUDENT');
  const [mode, setMode] = useState('LOGIN');
  const [username, setUsername] = useState(''); const [invigilatorName, setInvigilatorName] = useState(''); const [invList, setInvList] = useState([]);
  const [password, setPassword] = useState(''); const [showPwd, setShowPwd] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [verifyVal, setVerifyVal] = useState('');
  const [msg, setMsg] = useState({ err: false, text: '' });
  const [serviceStatus, setServiceStatus] = useState('starting');

  useEffect(() => {
    let active = true;
    const checkService = () => apiRequest('/api/health')
      .then(() => { if (active) setServiceStatus('ready'); })
      .catch(() => { if (active) setServiceStatus('unavailable'); });
    checkService(); apiRequest('/api/public/catalog').then(d => { if (Array.isArray(d?.invigilators)) setInvList(d.invigilators); }).catch(() => {});
    const timer = window.setInterval(checkService, 5000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);

  const switchCard = (p) => { setPanel(p); setMode('LOGIN'); setMsg({ err: false, text: '' }); setUsername(''); setInvigilatorName(''); setPassword(''); setNewPassword(''); setVerifyVal(''); };

  const submitForm = async (e) => {
    e.preventDefault();
    setMsg({ err: false, text: '' });
    const url = mode === 'LOGIN' ? '/api/portal/login' : mode === 'CHANGE' ? '/api/portal/change-password' : '/api/portal/forgot-password';
    const body = mode === 'LOGIN' ? { panel, username, password, invigilatorName } : mode === 'CHANGE' ? { panel, username, currentPassword: password, newPassword } : { panel, username, verificationValue: verifyVal, newPassword };
    try {
      const data = await apiRequest(url, { method: 'POST', body: JSON.stringify(body) });
      if (mode === 'LOGIN') setAuth(data);
      else { setMsg({ err: false, text: data.message }); setPassword(''); setNewPassword(''); }
    } catch (error) { setMsg({ err: true, text: error.message || 'Cannot connect to the local service.' }); }
  };

  const Watermark = () => (
    <img src="./seeta.logo.png" alt="" style={{ position: 'fixed', top: '54%', left: '50%', transform: 'translate(-50%, -50%)', width: '430px', height: '430px', objectFit: 'contain', opacity: 0.05, pointerEvents: 'none', zIndex: 0 }} />
  );

    if (publicVerify) {
    const st = publicVerify.student;
    return (
      <div style={{ minHeight: '100vh', background: '#091342', padding: '20px 14px', fontFamily: 'Segoe UI, Arial, sans-serif' }}>
        <div style={{ maxWidth: '640px', margin: '0 auto', background: '#fff', borderRadius: '12px', overflow: 'hidden', border: '3px solid #b59a3a', boxShadow: '0 12px 32px rgba(0,0,0,0.35)' }}>
          <div style={{ background: '#091342', color: '#fff', padding: '16px 20px', textAlign: 'center', borderBottom: '4px solid #b59a3a' }}>
            <img src="./seeta.logo.png" alt="Seeta University" style={{ width: '58px', height: '58px', background: '#fff', borderRadius: '50%', padding: '4px', marginBottom: '6px' }} />
            <div style={{ fontSize: '18px', fontWeight: '900' }}>SEETA UNIVERSITY</div>
            <div style={{ fontSize: '12px', color: '#fde047', fontWeight: '700' }}>OFFICIAL EXAMINATION PERMIT VERIFICATION</div>
          </div>
          <div style={{ padding: '20px' }}>
            {publicVerify.loading ? <div style={{ textAlign: 'center', padding: '24px', fontWeight: '700' }}>Verifying Cryptographic Permit Signature...</div> : !publicVerify.valid ? (
              <div style={{ padding: '18px', background: '#fee2e2', border: '2px solid #dc2626', borderRadius: '8px', color: '#991b1b', textAlign: 'center' }}>
                <div style={{ fontSize: '18px', fontWeight: '900', marginBottom: '6px' }}>INVALID / UNVERIFIED PERMIT</div>
                <div>{publicVerify.error}</div>
              </div>
            ) : (
              <div>
                <div style={{ padding: '10px 14px', borderRadius: '8px', textAlign: 'center', fontWeight: '900', fontSize: '14px', marginBottom: '16px', background: publicVerify.eligible ? '#dcfce7' : '#fee2e2', color: publicVerify.eligible ? '#166534' : '#991b1b', border: '2px solid ' + (publicVerify.eligible ? '#16a34a' : '#dc2626') }}>
                  {publicVerify.statusLabel} <button type='button' onClick={() => speakPublicVerify(publicVerify)} style={{ marginLeft: '8px', padding: '3px 8px', background: '#091342', color: '#fde047', border: 0, borderRadius: '4px', fontSize: '11px', cursor: 'pointer', minHeight: 'auto' }}>🔊 Speak</button>
                </div>
                <div style={{ display: 'flex', gap: '16px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '16px', padding: '12px', background: '#f8fafc', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                  {st.photo_url ? <img src={assetUrl(st.photo_url)} alt="Student" style={{ width: '104px', height: '118px', objectFit: 'cover', borderRadius: '6px', border: '2px solid #091342' }} /> : <div style={{ width: '104px', height: '118px', borderRadius: '6px', border: '2px solid #091342', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px', fontWeight: '700' }}>NO PHOTO</div>}
                  <div style={{ flex: 1, minWidth: '210px', fontSize: '13.5px', lineHeight: '1.65' }}>
                    <div><strong>Full Name:</strong> {st.full_name}</div>
                    <div><strong>Reg Number:</strong> {st.reg_no}</div>
                    <div><strong>Gender:</strong> {st.gender} &nbsp;|&nbsp; <strong>Year:</strong> {st.year_of_study}</div>
                    <div><strong>Faculty:</strong> {st.faculty_name}</div>
                    <div><strong>Programme:</strong> {st.programme}</div>
                    <div style={{ marginTop: '4px', display: 'inline-block', background: '#091342', color: '#fde047', padding: '2px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: '800' }}>REGISTRY SERIAL: {st.security_serial}</div>
                  </div>
                </div>
                <div style={{ fontWeight: '800', fontSize: '13px', color: '#091342', marginBottom: '6px' }}>REGISTERED EXAMINATIONS ({(publicVerify.papers || []).length})</div>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                  <thead><tr style={{ background: '#f1f5f9' }}><th style={{ padding: '7px', border: '1px solid #cbd5e1', textAlign: 'left' }}>Module</th><th style={{ padding: '7px', border: '1px solid #cbd5e1' }}>Lecturer &amp; Invigilator</th><th style={{ padding: '7px', border: '1px solid #cbd5e1' }}>Date &amp; Room</th></tr></thead>
                  <tbody>{(publicVerify.papers || []).map((p, idx) => <tr key={idx}><td style={{ padding: '7px', border: '1px solid #cbd5e1' }}><b>{p.module_code}</b> - {p.module_name}</td><td style={{ padding: '7px', border: '1px solid #cbd5e1' }}>{p.lecturer_name || 'Lecturer'} / {p.invigilator_name || 'Invigilator'}</td><td style={{ padding: '7px', border: '1px solid #cbd5e1' }}>{String(p.exam_date || '').slice(0, 10)} ({p.venue})</td></tr>)}</tbody>
                </table>
              </div>
            )}
            <button onClick={() => { window.history.replaceState({}, '', window.location.pathname); setPublicVerify(null); }} style={{ marginTop: '16px', width: '100%', padding: '11px', background: '#091342', color: '#fff', border: 0, borderRadius: '6px', fontWeight: '700', cursor: 'pointer' }}>Open Seeta University Portal</button>
          </div>
        </div>
      </div>
    );
  }
    if (publicVerify) {
    const st = publicVerify.student;
    return (
      <div style={{ minHeight: '100vh', background: '#091342', padding: '18px 12px', fontFamily: 'Segoe UI, Arial, sans-serif' }}>
        <div style={{ maxWidth: '620px', margin: '0 auto', background: '#fff', borderRadius: '12px', overflow: 'hidden', border: '3px solid #b59a3a' }}>
          <div style={{ background: '#091342', color: '#fff', padding: '14px', textAlign: 'center', borderBottom: '4px solid #b59a3a' }}>
            <img src="./seeta.logo.png" alt="Seeta" style={{ width: '54px', height: '54px', background: '#fff', borderRadius: '50%', padding: '4px' }} />
            <div style={{ fontSize: '18px', fontWeight: '900' }}>SEETA UNIVERSITY</div>
            <div style={{ fontSize: '12px', color: '#fde047', fontWeight: '700' }}>INSTANT PERMIT QR VERIFICATION</div>
          </div>
          <div style={{ padding: '18px' }}>
            {publicVerify.loading ? <div style={{ textAlign: 'center', padding: '20px', fontWeight: '700' }}>Verifying Permit...</div> : !publicVerify.valid ? (
              <div style={{ padding: '16px', background: '#fee2e2', border: '2px solid #dc2626', borderRadius: '8px', color: '#991b1b', textAlign: 'center', fontWeight: '800' }}>{publicVerify.error}</div>
            ) : (
              <div>
                <div style={{ padding: '9px', borderRadius: '8px', textAlign: 'center', fontWeight: '900', marginBottom: '14px', background: publicVerify.eligible ? '#dcfce7' : '#fee2e2', color: publicVerify.eligible ? '#166534' : '#991b1b' }}>{publicVerify.statusLabel} <button type='button' onClick={() => speakPublicVerify(publicVerify)} style={{ marginLeft: '8px', padding: '3px 8px', background: '#091342', color: '#fde047', border: 0, borderRadius: '4px', fontSize: '11px', cursor: 'pointer', minHeight: 'auto' }}>🔊 Speak</button></div>
                <div style={{ display: 'flex', gap: '14px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '14px', padding: '10px', background: '#f8fafc', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                  {st.photo_url && <img src={assetUrl(st.photo_url)} alt="Student" style={{ width: '96px', height: '110px', objectFit: 'cover', borderRadius: '6px', border: '2px solid #091342' }} />}
                  <div style={{ flex: 1, fontSize: '13px', lineHeight: '1.6' }}>
                    <div><b>Name:</b> {st.full_name}</div>
                    <div><b>Reg No:</b> {st.reg_no} • <b>Gender:</b> {st.gender}</div>
                    <div><b>Faculty:</b> {st.faculty_name}</div>
                    <div><b>Programme:</b> {st.programme} ({st.year_of_study})</div>
                  </div>
                </div>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                  <thead><tr style={{ background: '#f1f5f9' }}><th style={{ padding: '6px', border: '1px solid #cbd5e1', textAlign: 'left' }}>Module</th><th style={{ padding: '6px', border: '1px solid #cbd5e1' }}>Date &amp; Room</th></tr></thead>
                  <tbody>{(publicVerify.papers || []).map((p, idx) => <tr key={idx}><td style={{ padding: '6px', border: '1px solid #cbd5e1' }}><b>{p.module_code}</b> - {p.module_name}</td><td style={{ padding: '6px', border: '1px solid #cbd5e1' }}>{String(p.exam_date || '').slice(0, 10)} ({p.venue})</td></tr>)}</tbody>
                </table>
              </div>
            )}
            <button onClick={() => { window.history.replaceState({}, '', window.location.pathname); setPublicVerify(null); }} style={{ marginTop: '14px', width: '100%', padding: '10px', background: '#091342', color: '#fff', border: 0, borderRadius: '6px', fontWeight: '700' }}>Open Portal</button>
          </div>
        </div>
      </div>
    );
  }
    if (publicVerify) {
    const st = publicVerify.student;
    return (
      <div style={{ minHeight: '100vh', background: '#091342', padding: '18px 12px', fontFamily: 'Segoe UI, Arial, sans-serif' }}>
        <div style={{ maxWidth: '620px', margin: '0 auto', background: '#fff', borderRadius: '12px', overflow: 'hidden', border: '3px solid #b59a3a' }}>
          <div style={{ background: '#091342', color: '#fff', padding: '14px', textAlign: 'center', borderBottom: '4px solid #b59a3a' }}>
            <img src="./seeta.logo.png" alt="Seeta" style={{ width: '54px', height: '54px', background: '#fff', borderRadius: '50%', padding: '4px' }} />
            <div style={{ fontSize: '18px', fontWeight: '900' }}>SEETA UNIVERSITY</div>
            <div style={{ fontSize: '12px', color: '#fde047', fontWeight: '700' }}>INSTANT PERMIT QR VERIFICATION</div>
          </div>
          <div style={{ padding: '18px' }}>
            {publicVerify.loading ? <div style={{ textAlign: 'center', padding: '20px', fontWeight: '700' }}>Verifying Permit...</div> : !publicVerify.valid ? (
              <div style={{ padding: '16px', background: '#fee2e2', border: '2px solid #dc2626', borderRadius: '8px', color: '#991b1b', textAlign: 'center', fontWeight: '800' }}>{publicVerify.error}</div>
            ) : (
              <div>
                <div style={{ padding: '9px', borderRadius: '8px', textAlign: 'center', fontWeight: '900', marginBottom: '14px', background: publicVerify.eligible ? '#dcfce7' : '#fee2e2', color: publicVerify.eligible ? '#166534' : '#991b1b' }}>{publicVerify.statusLabel} <button type='button' onClick={() => speakPublicVerify(publicVerify)} style={{ marginLeft: '8px', padding: '3px 8px', background: '#091342', color: '#fde047', border: 0, borderRadius: '4px', fontSize: '11px', cursor: 'pointer', minHeight: 'auto' }}>🔊 Speak</button></div>
                <div style={{ display: 'flex', gap: '14px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '14px', padding: '10px', background: '#f8fafc', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                  {st.photo_url && <img src={assetUrl(st.photo_url)} alt="Student" style={{ width: '96px', height: '110px', objectFit: 'cover', borderRadius: '6px', border: '2px solid #091342' }} />}
                  <div style={{ flex: 1, fontSize: '13px', lineHeight: '1.6' }}>
                    <div><b>Name:</b> {st.full_name}</div>
                    <div><b>Reg No:</b> {st.reg_no} • <b>Gender:</b> {st.gender}</div>
                    <div><b>Faculty:</b> {st.faculty_name}</div>
                    <div><b>Programme:</b> {st.programme} ({st.year_of_study})</div>
                  </div>
                </div>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                  <thead><tr style={{ background: '#f1f5f9' }}><th style={{ padding: '6px', border: '1px solid #cbd5e1', textAlign: 'left' }}>Module</th><th style={{ padding: '6px', border: '1px solid #cbd5e1' }}>Date &amp; Room</th></tr></thead>
                  <tbody>{(publicVerify.papers || []).map((p, idx) => <tr key={idx}><td style={{ padding: '6px', border: '1px solid #cbd5e1' }}><b>{p.module_code}</b> - {p.module_name}</td><td style={{ padding: '6px', border: '1px solid #cbd5e1' }}>{String(p.exam_date || '').slice(0, 10)} ({p.venue})</td></tr>)}</tbody>
                </table>
              </div>
            )}
            <button onClick={() => { window.history.replaceState({}, '', window.location.pathname); setPublicVerify(null); }} style={{ marginTop: '14px', width: '100%', padding: '10px', background: '#091342', color: '#fff', border: 0, borderRadius: '6px', fontWeight: '700' }}>Open Portal</button>
          </div>
        </div>
      </div>
    );
  }
    if (publicVerify) {
    const st = publicVerify.student;
    return (
      <div style={{ minHeight: '100vh', background: '#091342', padding: '18px 12px', fontFamily: 'Segoe UI, Arial, sans-serif' }}>
        <div style={{ maxWidth: '620px', margin: '0 auto', background: '#fff', borderRadius: '12px', overflow: 'hidden', border: '3px solid #b59a3a' }}>
          <div style={{ background: '#091342', color: '#fff', padding: '14px', textAlign: 'center', borderBottom: '4px solid #b59a3a' }}>
            <img src="./seeta.logo.png" alt="Seeta" style={{ width: '54px', height: '54px', background: '#fff', borderRadius: '50%', padding: '4px' }} />
            <div style={{ fontSize: '18px', fontWeight: '900' }}>SEETA UNIVERSITY</div>
            <div style={{ fontSize: '12px', color: '#fde047', fontWeight: '700' }}>INSTANT PERMIT QR VERIFICATION</div>
          </div>
          <div style={{ padding: '18px' }}>
            {publicVerify.loading ? <div style={{ textAlign: 'center', padding: '20px', fontWeight: '700' }}>Verifying Permit...</div> : !publicVerify.valid ? (
              <div style={{ padding: '16px', background: '#fee2e2', border: '2px solid #dc2626', borderRadius: '8px', color: '#991b1b', textAlign: 'center', fontWeight: '800' }}>{publicVerify.error}</div>
            ) : (
              <div>
                <div style={{ padding: '9px', borderRadius: '8px', textAlign: 'center', fontWeight: '900', marginBottom: '14px', background: publicVerify.eligible ? '#dcfce7' : '#fee2e2', color: publicVerify.eligible ? '#166534' : '#991b1b' }}>{publicVerify.statusLabel} <button type='button' onClick={() => speakPublicVerify(publicVerify)} style={{ marginLeft: '8px', padding: '3px 8px', background: '#091342', color: '#fde047', border: 0, borderRadius: '4px', fontSize: '11px', cursor: 'pointer', minHeight: 'auto' }}>🔊 Speak</button></div>
                <div style={{ display: 'flex', gap: '14px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '14px', padding: '10px', background: '#f8fafc', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                  {st.photo_url && <img src={assetUrl(st.photo_url)} alt="Student" style={{ width: '96px', height: '110px', objectFit: 'cover', borderRadius: '6px', border: '2px solid #091342' }} />}
                  <div style={{ flex: 1, fontSize: '13px', lineHeight: '1.6' }}>
                    <div><b>Name:</b> {st.full_name}</div>
                    <div><b>Reg No:</b> {st.reg_no} • <b>Gender:</b> {st.gender}</div>
                    <div><b>Faculty:</b> {st.faculty_name}</div>
                    <div><b>Programme:</b> {st.programme} ({st.year_of_study})</div>
                  </div>
                </div>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                  <thead><tr style={{ background: '#f1f5f9' }}><th style={{ padding: '6px', border: '1px solid #cbd5e1', textAlign: 'left' }}>Module</th><th style={{ padding: '6px', border: '1px solid #cbd5e1' }}>Date &amp; Room</th></tr></thead>
                  <tbody>{(publicVerify.papers || []).map((p, idx) => <tr key={idx}><td style={{ padding: '6px', border: '1px solid #cbd5e1' }}><b>{p.module_code}</b> - {p.module_name}</td><td style={{ padding: '6px', border: '1px solid #cbd5e1' }}>{String(p.exam_date || '').slice(0, 10)} ({p.venue})</td></tr>)}</tbody>
                </table>
              </div>
            )}
            <button onClick={() => { window.history.replaceState({}, '', window.location.pathname); setPublicVerify(null); }} style={{ marginTop: '14px', width: '100%', padding: '10px', background: '#091342', color: '#fff', border: 0, borderRadius: '6px', fontWeight: '700' }}>Open Portal</button>
          </div>
        </div>
      </div>
    );
  }
  if (showSplash) return (<div style={{position:'fixed',inset:0,background:'linear-gradient(135deg,#060d2e,#142878)',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',color:'#fff',fontFamily:'Segoe UI,sans-serif',zIndex:9999}}><img src='./seeta.logo.png' alt='Seeta University' style={{width:125,height:125,objectFit:'contain',background:'#fff',borderRadius:'50%',padding:10,boxShadow:'0 12px 35px rgba(0,0,0,0.45)',marginBottom:20}}/><div style={{fontSize:26,fontWeight:900,letterSpacing:1}}>SEETA UNIVERSITY</div><div style={{fontSize:13,color:'#fde047',fontWeight:700,marginTop:4}}>EXAMINATION PERMIT VERIFICATION SYSTEM</div><div style={{width:180,height:4,background:'rgba(255,255,255,0.2)',borderRadius:99,overflow:'hidden',marginTop:22}}><div style={{width:'100%',height:'100%',background:'#d4af37'}}/></div></div>); if (auth) {
    return (
      <div style={{ minHeight: '100vh', background: '#f0f4f8', position: 'relative' }}>
        <Watermark />
        <nav className="no-print" style={{ position: 'relative', zIndex: 2, background: '#091342', color: '#fff', padding: '12px 30px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', borderBottom: '4px solid #b59a3a' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <img src="./seeta.logo.png" alt="" style={{ width: '48px', height: '48px', background: '#fff', padding: '3px', borderRadius: '6px', objectFit: 'contain' }} />
            <div><h2 style={{ margin: 0, fontSize: '18px' }}>SEETA UNIVERSITY  |  {auth.role} PANEL</h2><small style={{ color: '#e2d18b' }}>Welcome, {auth.name}</small></div>
          </div>
          <button onClick={() => setAuth(null)} style={{ padding: '8px 16px', background: '#dc2626', color: '#fff', border: 'none', borderRadius: '4px', fontWeight: 'bold', cursor: 'pointer' }}>Sign Out</button>
        </nav>
        <div style={{ position: 'relative', zIndex: 1, maxWidth: '1120px', margin: '25px auto', padding: '0 20px' }}>
          {auth.role === 'ADMIN' && <AdminDashboard token={auth.token} />}
          {auth.role === 'INVIGILATOR' && <InvigilatorPortal token={auth.token} name={auth.name} />}
          {auth.role === 'STUDENT' && <StudentPortal regNo={auth.regNo} token={auth.token} />}
        </div>
      </div>
    );
  }

  const labels = {
    STUDENT: { u: 'Student Full Names (e.g. NABUKEERA JUSTINE)', p: 'Password (Registration Number)', v: 'Registration Number or Email' },
    ADMIN: { u: 'Admin Username (ADMIN)', p: 'Admin Password', v: 'Recovery PIN' },
    INVIGILATOR: { u: 'Username (INVIGILATOR)', p: 'Password (invigilator@SU)', v: 'Recovery PIN' }
  };

  return (
    <div style={{ minHeight: '100vh', background: '#f0f4f8', position: 'relative' }}>
      <Watermark />
      <header style={{ position: 'relative', zIndex: 2, background: 'linear-gradient(135deg, #060d2e 0%, #091342 65%, #112266 100%)', color: '#fff', padding: '16px 32px', boxShadow: '0 4px 18px rgba(6,13,46,0.22)', display: 'flex', alignItems: 'center', gap: '14px', borderBottom: '4px solid #b59a3a' }}>
        <img src="./seeta.logo.png" alt="" style={{ width: '54px', height: '54px', background: '#fff', padding: '4px', borderRadius: '8px', objectFit: 'contain' }} />
        <div><h1 style={{ margin: 0, fontSize: '20px' }}>SEETA UNIVERSITY</h1><small style={{ color: '#e2d18b', fontWeight: 'bold', letterSpacing: '1px' }}>ACCENDE MENTIBUS</small></div>
      </header>
      <div style={{ position: 'relative', zIndex: 1, maxWidth: '1020px', width: '92%', margin: '30px auto' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(215px, 1fr))', gap: '16px', marginBottom: '26px' }}>
          {[['STUDENT', 'Student Panel', 'View tuition balance, clearance & print permit'], ['ADMIN', 'Admin Panel', 'Register students, special permits, suspend & staff'], ['INVIGILATOR', 'Invigilator Panel', 'Live camera QR scanner & hall audit reports'], ['HELP', 'Help', 'Login instructions & password recovery']].map(([id, title, desc]) => (
            <div key={id} onClick={() => switchCard(id)} style={{ background: panel === id ? '#091342' : 'rgba(255,255,255,0.95)', color: panel === id ? '#fff' : '#091342', padding: '20px', borderRadius: '8px', cursor: 'pointer', border: panel === id ? '2px solid #b59a3a' : '1px solid #cbd5e1' }}>
              <h3 style={{ margin: '0 0 6px', color: panel === id ? '#e2d18b' : '#091342' }}>{title}</h3>
              <p style={{ margin: 0, fontSize: '13px', opacity: 0.85 }}>{desc}</p>
            </div>
          ))}
        </div>
        {panel === 'HELP' ? (
          <div style={{ background: 'rgba(255,255,255,0.96)', padding: '26px', borderRadius: '8px', borderTop: '5px solid #b59a3a' }}>
            <h2 style={{ marginTop: 0, color: '#091342' }}>System Help & User Guide</h2>
            <h2 style={{ marginTop: 0, color: '#091342' }}>Examination Rules & Regulations</h2>
            <ol>
              <li>Bring your valid student identification and examination permit to every paper.</li>
              <li>Arrive at the assigned venue before the examination start time and follow invigilator instructions.</li>
              <li>Only sit papers assigned to your permit; report any timetable discrepancy to the Academic Registrar before the exam.</li>
              <li>Mobile phones, smart devices, unauthorized notes, and communication during an examination are prohibited.</li>
              <li>Do not leave the examination room without permission. Report suspected malpractice immediately.</li>
              <li>Permit validity depends on current fee clearance, course registration, and absence of an academic hold.</li>
            </ol>
            <p>For access issues, contact the Academic Registrar. Passwords and recovery PINs are not displayed in this panel.</p>
          </div>
        ) : (
          <div style={{ maxWidth: '440px', margin: '0 auto', background: 'rgba(255,255,255,0.97)', padding: '28px', borderRadius: '8px', borderTop: '5px solid #091342', boxShadow: '0 4px 14px rgba(0,0,0,0.08)' }}>
            <div style={{ textAlign: 'center', marginBottom: '16px' }}>
              <img src="./seeta.logo.png" alt="" style={{ width: '80px', height: '80px', objectFit: 'contain' }} />
              <h3 style={{ margin: '8px 0 0', color: '#091342' }}>{mode === 'LOGIN' ? panel + ' PANEL LOGIN' : mode === 'CHANGE' ? 'CHANGE PASSWORD' : 'RESET PASSWORD'}</h3>
            </div>
            <form onSubmit={submitForm} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <input value={username} onChange={e => setUsername(e.target.value)} placeholder={labels[panel].u} required style={{ padding: '10px', borderRadius: '5px', border: '1px solid #cbd5e1' }} />
{panel === 'INVIGILATOR' && mode === 'LOGIN' && (<><datalist id='login-inv-list'>{invList.map((iv, idx) => <option key={idx} value={iv.full_name} />)}</datalist><input list='login-inv-list' value={invigilatorName} onChange={e => setInvigilatorName(e.target.value)} placeholder='Invigilator Full Name (Select or Type)' required style={{ padding: '10px', borderRadius: '5px', border: '1px solid #cbd5e1' }} /></>)}
              {mode === 'FORGOT' ? <input value={verifyVal} onChange={e => setVerifyVal(e.target.value)} placeholder={labels[panel].v} required style={{ padding: '10px', borderRadius: '5px', border: '1px solid #cbd5e1' }} /> : <div style={{ position: 'relative', display: 'flex' }}><input type={showPwd ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} placeholder={mode === 'CHANGE' ? 'Current Password' : labels[panel].p} required style={{ width: '100%', padding: '10px 40px 10px 10px', borderRadius: '5px', border: '1px solid #cbd5e1' }} /><button type='button' aria-label={showPwd ? 'Hide password' : 'Show password'} onClick={() => setShowPwd(!showPwd)} style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'transparent', border: 'none', padding: 0, width: '24px', height: '24px', minHeight: '24px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#475569', cursor: 'pointer' }}>{showPwd ? <svg width='18' height='18' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2'><path d='M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a21.77 21.77 0 0 1 5.06-5.94'/><path d='M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a21.8 21.8 0 0 1-2.16 3.19'/><line x1='1' y1='1' x2='23' y2='23'/></svg> : <svg width='18' height='18' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2'><path d='M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z'/><circle cx='12' cy='12' r='3'/></svg>}</button></div>}
              {mode !== 'LOGIN' && <input type={showPwd ? 'text' : 'password'} value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="New Password (at least 8 characters)" minLength={8} required style={{ padding: '10px', borderRadius: '5px', border: '1px solid #cbd5e1' }} />}
              <button type="submit" style={{ padding: '12px', background: '#091342', color: '#fff', border: 'none', borderRadius: '5px', fontWeight: 'bold', cursor: 'pointer' }}>{mode === 'LOGIN' ? 'Sign In' : 'Save New Password'}</button>
            </form>
            {msg.text && <div style={{ marginTop: '12px', padding: '10px', borderRadius: '5px', fontSize: '13px', fontWeight: 'bold', background: msg.err ? '#fee2e2' : '#dcfce7', color: msg.err ? '#991b1b' : '#14532d' }}>{msg.text}</div>}
            <div style={{ marginTop: '16px', paddingTop: '12px', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
              {mode !== 'LOGIN' ? <span onClick={() => setMode('LOGIN')} style={{ color: '#091342', fontWeight: 'bold', cursor: 'pointer' }}>Back to Login</span> : <><span onClick={() => setMode('FORGOT')} style={{ color: '#b59a3a', fontWeight: 'bold', cursor: 'pointer' }}>Forgot Password?</span><span onClick={() => setMode('CHANGE')} style={{ color: '#091342', fontWeight: 'bold', cursor: 'pointer' }}>Change Password</span></>}
            </div>
          </div>
        )}
        <p style={{ textAlign: 'center', color: serviceStatus === 'ready' ? '#166534' : '#9a3412', fontSize: '13px', fontWeight: 'bold' }}>
          {serviceStatus === 'ready' ? 'System Online & Synchronized  |  Seeta University Academic Registry - P.O. Box 412, Mukono, Uganda' : serviceStatus === 'starting' ? 'Starting local services | ' : 'Local service unavailable. Restart the application.'}
        </p>
      </div>
    </div>
  );
}



