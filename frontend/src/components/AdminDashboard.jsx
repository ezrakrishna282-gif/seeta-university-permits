import React, { useState, useEffect } from 'react';
import { apiRequest, assetUrl } from '../api';
import { QRCodeCanvas } from 'qrcode.react';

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
export default function AdminDashboard({ token }) {
  const [tab, setTab] = useState('students');
    const [registry, setRegistry] = useState(() => {
    try {
      const cached = JSON.parse(localStorage.getItem('seeta_admin_registry_cache') || 'null');
      if (cached && Array.isArray(cached.students)) return { faculties: [], lecturers: [], invigilators: [], modules: [], students: [], papers: [], reports: [], ...cached };
    } catch {}
    return { faculties: [], lecturers: [], invigilators: [], modules: [], students: [], papers: [], reports: [] };
  });
  const [msg, setMsg] = useState('');
  const [showReg, setShowReg] = useState(false);
  const [showTheme, setShowTheme] = useState(false);
  const [confirmEdit, setConfirmEdit] = useState(false);
  const [batchPapers, setBatchPapers] = useState([{ module_code: '', module_name: '', lecturer_name: '', invigilator_name: '', exam_date: '2026-12-15', exam_time: '09:00 AM - 12:00 PM', venue: 'MAIN HALL A' }]);
  const [batchStudents, setBatchStudents] = useState([{ reg_no: '', full_name: '', amount_paid: 1850000, gender: 'Male', photo_url: '', _prev: '' }]); const [student, setStudent] = useState({ reg_no: '', full_name: '', faculty_name: '', programme: 'BSc. Software Engineering', total_fees: 1850000, amount_paid: 1850000, photo_url: '', trimester: 'Trimester I', year_of_study: 'Year 1', quick_module_code: '', quick_module_name: '', quick_lecturer: '', quick_invigilator: '', quick_venue: 'MAIN HALL A' });
  const [faculty, setFaculty] = useState({ faculty_name: '', dean_name: '' });
  const [lecturer, setLecturer] = useState({ lecturer_name: '', faculty_name: '', courses_assigned: '' });
  const [invigForm, setInvigForm] = useState({ full_name: '', username: '', password: '', security_pin: '8888' });
  const [bulkMods, setBulkMods] = useState([{ module_code: '', module_name: '', lecturer_name: '', invigilator_name: '', exam_date: '', exam_time: '09:00 AM - 12:00 PM', venue: 'MAIN HALL A' }]); const [module, setModule] = useState({ faculty_name: '', course_name: '', module_code: '', module_name: '', lecturer_name: '', invigilator_name: '', exam_date: '', exam_time: '09:00 AM - 12:00 PM', venue: 'MAIN HALL A' });
  const [search, setSearch] = useState('');
  const [facFilter, setFacFilter] = useState('');
  const [stFilter, setStFilter] = useState('ALL');
  const [liveAudit, setLiveAudit] = useState([]);
  const [feePolicy, setFeePolicy] = useState({ phaseName: 'MODULE ONE EXAMS', minPercent: 60 });
  const [previewStudent, setPreviewStudent] = useState(null);
  const [editModal, setEditModal] = useState(null);
  const [theme, setTheme] = useState(() => { try { return { bgColor: '#ffffff', borderColor: '#091342', permitTitle: 'MODULE ONE EXAMINATION PERMIT', ...JSON.parse(localStorage.getItem('seeta_permit_theme') || '{}') }; } catch { return { bgColor: '#ffffff', borderColor: '#091342', permitTitle: 'MODULE ONE EXAMINATION PERMIT' }; } });
  const allFacs = [...new Set(['Faculty of Engineering and Technology', 'Faculty of Business and Management', 'Faculty of Computing and Information Science', 'Faculty of Education and Humanities', 'Faculty of Health Sciences', 'Faculty of Law and Governance', ...registry.faculties.map(f => f.faculty_name)].filter(Boolean))];
  const allCourses = [...new Set(['BSc. Software Engineering', 'BSc. Computer Science', 'Bachelor of Information Technology', 'Bachelor of Business Administration', 'Bachelor of Accounting and Finance', 'Bachelor of Laws (LLB)', 'Bachelor of Science in Nursing', 'Bachelor of Education', ...registry.modules.map(m => m.course_name), ...registry.students.map(s => s.programme)].filter(Boolean))];
  const allInvigs = [...new Set(['Dr. Sarah Namukasa', ...registry.invigilators.map(i => i.full_name)].filter(Boolean))];
  const allLecs = [...new Set(registry.lecturers.map(l => l.lecturer_name).filter(Boolean))];
  const allVenues = [...new Set(['MAIN HALL A', 'MAIN HALL B', 'ICT LAB 1', 'SCIENCE BLOCK ROOM 4', 'AUDITORIUM', ...registry.modules.map(m => m.venue)].filter(Boolean))];
  const allTimes = [...new Set(['08:30 AM - 11:30 AM', '09:00 AM - 12:00 PM', '02:00 PM - 05:00 PM', ...registry.modules.map(m => m.exam_time)].filter(Boolean))];
  const allMods = [...new Map([...registry.modules, ...registry.papers].filter(m => m.module_code).map(m => [m.module_code, m])).values()];

        const syncAndCacheRegistry = (nextReg) => {
    try {
      const slim = {
        ...nextReg,
        students: (nextReg.students || []).map(s => ({ ...s, photo_url: (s.photo_url && s.photo_url.startsWith('data:')) ? '' : (s.photo_url || '') }))
      };
      localStorage.setItem('seeta_admin_registry_cache', JSON.stringify(slim));
    } catch {}
    return nextReg;
  };
  const load = () => {
    apiRequest('/api/admin/registry?_t=' + Date.now(), { token }).then(async d => {
      if (!d) return;
      let cached = null;
      let deletedSet = new Set();
      try { cached = JSON.parse(localStorage.getItem('seeta_admin_registry_cache') || 'null'); } catch {}
      try { deletedSet = new Set(JSON.parse(localStorage.getItem('seeta_deleted_regs') || '[]')); } catch {}
      const srvStudents = (d.students || []).filter(x => !deletedSet.has(String(x.reg_no || '').trim().toUpperCase()));
      const srvRegs = new Set(srvStudents.map(x => String(x.reg_no || '').trim().toUpperCase()));
      const missingLocal = (cached?.students || []).filter(x => {
        const r = String(x.reg_no || '').trim().toUpperCase();
        return r && !deletedSet.has(r) && !srvRegs.has(r);
      });
      const mergedStudents = [...missingLocal, ...srvStudents];
      const mergedPapers = [
        ...(cached?.papers || []).filter(p => missingLocal.some(ms => String(ms.reg_no || '').trim().toUpperCase() === String(p.reg_no || '').trim().toUpperCase())),
        ...(d.papers || []).filter(p => !deletedSet.has(String(p.reg_no || '').trim().toUpperCase()))
      ];
      setRegistry(p => syncAndCacheRegistry({ ...p, ...d, students: mergedStudents, papers: mergedPapers }));
      if (missingLocal.length > 0) {
        for (const ms of missingLocal) {
          const mp = mergedPapers.filter(p => String(p.reg_no || '').trim().toUpperCase() === String(ms.reg_no || '').trim().toUpperCase());
          try { await apiRequest('/api/admin/students', { token, method: 'POST', body: JSON.stringify({ ...ms, papers: mp }) }); } catch {}
        }
      }
    }).catch(e => setMsg(e.message));
    apiRequest('/api/reports/summary', { token }).then(d => { if (Array.isArray(d?.logs)) setLiveAudit(d.logs); }).catch(() => {});
  };
  useEffect(() => { try { if (registry.students.length) syncAndCacheRegistry(registry); } catch {} }, [registry]);
  useEffect(() => { load(); apiRequest('/api/policy').then(d => { if (d?.minPercent >= 0) setFeePolicy(d); }).catch(() => {}); }, [token]);

  const saveTheme = (n) => { setTheme(n); localStorage.setItem('seeta_permit_theme', JSON.stringify(n)); setMsg('Permit theme updated.'); };
  const post = async (url, body) => { try { const d = await apiRequest(url, { token, method: 'POST', body: JSON.stringify(body) }); setMsg(d.message || 'Saved.'); load(); return true; } catch (e) { setMsg(e.message); return false; } };
  const compressToDataUrl = (file) => new Promise((resolve) => {
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas');
    const scale = Math.min(1, 240 / Math.max(img.width, img.height));
    c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    resolve(c.toDataURL('image/jpeg', 0.82));
  };
  img.src = URL.createObjectURL(file);
});
const uploadPhoto = async (e, setter, obj) => {
  const f = e.target.files?.[0]; if (!f) return;
  const dataUrl = await compressToDataUrl(f);
  setter({ ...obj, photo_url: dataUrl, _prev: dataUrl });
  setMsg('Student passport photo attached permanently.');
};
const uploadRowPhoto = async (e, idx) => {
  const f = e.target.files?.[0]; if (!f) return;
  const dataUrl = await compressToDataUrl(f);
  setBatchStudents(bs => bs.map((r, j) => j === idx ? { ...r, photo_url: dataUrl, _prev: dataUrl } : r));
};
const applyPolicy = async (phaseName, minPercent) => {
  try { const r = await apiRequest('/api/admin/policy', { token, method: 'POST', body: JSON.stringify({ phaseName, minPercent: Number(minPercent) }) }); if (r.policy) setFeePolicy(r.policy); setMsg(r.message); load(); } catch (e) { setMsg(e.message); }
};
const [showFinance, setShowFinance] = useState(false);
const [selectedFinReg, setSelectedFinReg] = useState('');
const [finSearch, setFinSearch] = useState('');
const [finForm, setFinForm] = useState({ reg_no: '', amount: '', provider: 'MTN MoMo', payment_date: new Date().toISOString().slice(0, 10) });
const [payLedger, setPayLedger] = useState(() => {
  try { return JSON.parse(localStorage.getItem('seeta_payment_ledger') || '[]'); } catch { return []; }
});
const openFinancePortal = async () => {
  setShowFinance(v => !v);
  try {
    const d = await apiRequest('/api/finance/ledger', { token });
    if (Array.isArray(d?.payments) && d.payments.length) {
      setPayLedger(prev => {
        const merged = [...d.payments, ...prev.filter(x => !d.payments.some(y => y.tx_ref === x.tx_ref))].slice(0, 200);
        try { localStorage.setItem('seeta_payment_ledger', JSON.stringify(merged)); } catch {}
        return merged;
      });
    }
  } catch {}
};
const recordAutoPayment = async (e) => {
  e.preventDefault();
  const rNo = String(finForm.reg_no || '').trim().toUpperCase();
  const amt = Number(finForm.amount || 0);
  if (!rNo || amt <= 0) { setMsg('Select a student and enter a valid payment amount.'); return; }
  const target = registry.students.find(s => String(s.reg_no || '').trim().toUpperCase() === rNo);
  const txRef = 'TX-' + Date.now();
  const pDate = finForm.payment_date || new Date().toISOString().slice(0, 10);
  const prov = finForm.provider || 'MTN MoMo';
  if (target) {
    const newPaid = Number(target.amount_paid || 0) + amt;
    const tot = Number(target.total_fees || 1850000);
    const pct = tot > 0 ? (newPaid / tot) * 100 : 100;
    const newStatus = Number(target.permit_status) === 2 ? 2 : (pct >= Number(feePolicy.minPercent || 60) ? 1 : 0);
    const rec = { id: txRef, tx_ref: txRef, reg_no: target.reg_no, full_name: target.full_name, amount: amt, total_paid: newPaid, total_fees: tot, payment_date: pDate, provider: prov, permit_status: newStatus };
    setPayLedger(prev => { const next = [rec, ...prev].slice(0, 200); try { localStorage.setItem('seeta_payment_ledger', JSON.stringify(next)); } catch {} return next; });
    setRegistry(p => syncAndCacheRegistry({ ...p, students: p.students.map(x => x.reg_no === target.reg_no ? { ...x, amount_paid: newPaid, permit_status: newStatus } : x) }));
    setSelectedFinReg(target.reg_no);
    setMsg('Recorded UGX ' + amt.toLocaleString() + ' via ' + prov + ' (' + pDate + ') for ' + target.full_name + ' - Eligibility: ' + (newStatus ? 'CLEARED' : 'HELD'));
  }
  setFinForm({ ...finForm, amount: '' });
  try {
    const r = await apiRequest('/api/finance/payment-webhook', { token, method: 'POST', body: JSON.stringify({ reg_no: rNo, amount: amt, provider: prov, payment_date: pDate, tx_ref: txRef }) });
    if (r?.message) setMsg(r.message);
    load();
  } catch {}
};
const saveBulkModules = async (e) => {
  e.preventDefault();
  const valid = bulkMods.filter(m => m.module_code && m.module_name);
  if (!valid.length) return;
  for (const row of valid) {
    await apiRequest('/api/admin/modules', { token, method: 'POST', body: JSON.stringify({ faculty_name: module.faculty_name, course_name: module.course_name, ...row }) });
  }
  setMsg(valid.length + ' module(s) saved and added to dropdowns.');
  setBulkMods([{ module_code: '', module_name: '', lecturer_name: '', invigilator_name: '', exam_date: '', exam_time: '09:00 AM - 12:00 PM', venue: 'MAIN HALL A' }]);
  load();
};
  const autoFillCourseModules = (fac, crs) => {
    const cNorm = String(crs || '').trim().toLowerCase();
    const fNorm = String(fac || '').trim().toLowerCase();
    if (!cNorm) return;
    const matched = (registry.modules || []).filter(m => {
      const mc = String(m.course_name || '').trim().toLowerCase();
      const mf = String(m.faculty_name || '').trim().toLowerCase();
      return mc === cNorm && (!fNorm || !mf || mf === fNorm);
    });
    if (matched.length > 0) {
      setBatchPapers(matched.map(m => ({
        module_code: m.module_code || '',
        module_name: m.module_name || '',
        lecturer_name: m.lecturer_name || '',
        invigilator_name: m.invigilator_name || '',
        exam_date: m.exam_date ? String(m.exam_date).slice(0, 10) : '2026-12-15',
        exam_time: m.exam_time || '09:00 AM - 12:00 PM',
        venue: m.venue || 'MAIN HALL A'
      })));
      setMsg('Auto-filled ' + matched.length + ' registered module(s) for ' + crs + '.');
    }
  };
  const saveBatchStudents = async (e) => {
  e.preventDefault();
  const valid = batchStudents.filter(r => r.reg_no && r.full_name);
  if (!valid.length) { setMsg('Enter at least one Reg No and Full Name.'); return; }
    const topPaper = (student.quick_module_code || student.quick_module_name)
    ? [{ module_code: student.quick_module_code || 'MOD-1', module_name: student.quick_module_name || student.quick_module_code, lecturer_name: student.quick_lecturer || '', invigilator_name: student.quick_invigilator || '', exam_date: student.quick_date || '2026-12-15', exam_time: student.quick_time || '09:00 AM - 12:00 PM', venue: student.quick_venue || 'MAIN HALL A' }]
    : [];
  const papersToSend = [...topPaper, ...batchPapers.filter(p => p.module_code || p.module_name)].map((p, i) => ({ ...p, module_code: (p.module_code || ('MOD-' + (i + 1))).toUpperCase(), module_name: p.module_name || p.module_code }));
  try {
    const newStudents = [];
    const newPapers = [];
    for (const row of valid) {
      const cleanReg = String(row.reg_no).trim().toUpperCase(); try { const del = new Set(JSON.parse(localStorage.getItem('seeta_deleted_regs') || '[]')); del.delete(cleanReg); localStorage.setItem('seeta_deleted_regs', JSON.stringify([...del])); } catch {}
      const cleanName = String(row.full_name).trim().toUpperCase();
      const resp = await apiRequest('/api/admin/students', {
        token,
        method: 'POST',
        body: JSON.stringify({
          ...student,
          reg_no: cleanReg,
          full_name: cleanName,
          gender: row.gender || 'Male',
          amount_paid: row.amount_paid,
          photo_url: row.photo_url,
          papers: papersToSend
        })
      });
            const total = Number(student.total_fees || 1850000);
      const paid = Number(row.amount_paid ?? total);
      const cleared = total <= 0 || ((paid / total) * 100) >= 60;
      const fallbackStudent = { reg_no: cleanReg, full_name: cleanName, faculty_name: student.faculty_name, programme: student.programme, total_fees: total, amount_paid: paid, permit_status: cleared ? 1 : 0, fees_cleared: cleared ? 1 : 0, photo_url: row.photo_url || '', gender: row.gender || 'Male', academic_year: '2026/2027', year_of_study: student.year_of_study || 'Year 1' };
      newStudents.push({ ...fallbackStudent, ...(resp?.student || {}), photo_url: row.photo_url || resp?.student?.photo_url || '' });
      if (Array.isArray(resp?.papers) && resp.papers.length) {
        newPapers.push(...resp.papers);
      } else {
        newPapers.push(...papersToSend.map((p, pidx) => ({ id: 'loc-' + Date.now() + '-' + pidx, reg_no: cleanReg, faculty_name: student.faculty_name, course_name: student.programme, ...p })));
      }
    }
    const savedRegs = new Set(newStudents.map(x => String(x.reg_no).toUpperCase()));
    setRegistry(prev => syncAndCacheRegistry({
      ...prev,
      students: [...newStudents, ...(prev.students || []).filter(s => !savedRegs.has(String(s.reg_no).toUpperCase()))],
      papers: [...newPapers, ...(prev.papers || []).filter(p => !savedRegs.has(String(p.reg_no).toUpperCase()))]
    }));
    setFacFilter(''); setStFilter('ALL'); setSearch('');
    setMsg(valid.length + ' candidate(s) & ' + papersToSend.length + ' module(s) saved.');
    setBatchStudents([{ reg_no: '', full_name: '', amount_paid: 1850000, gender: 'Male', photo_url: '', _prev: '' }]);
    setBatchPapers([{ module_code: '', module_name: '', lecturer_name: '', invigilator_name: '', exam_date: '2026-12-15', exam_time: '09:00 AM - 12:00 PM', venue: 'MAIN HALL A' }]);
    setShowReg(false);
    load();
  } catch (err) {
    setMsg(err.message || 'Could not save candidate.');
  }
};
const exportCsv = () => {
    const rows = [['Reg No', 'Name', 'Faculty', 'Course', 'Billed', 'Paid', 'Status'].join(','), ...registry.students.map(s => [s.reg_no, JSON.stringify(s.full_name || ''), JSON.stringify(s.faculty_name || ''), JSON.stringify(s.programme || ''), s.total_fees, s.amount_paid, s.permit_status].join(','))];
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([rows.join('\n')], { type: 'text/csv' })); a.download = 'Seeta-Senate-Report.csv'; a.click();
  };
  const lbl = { display: 'block', fontSize: '11px', fontWeight: '700', color: '#475569', textTransform: 'uppercase', marginBottom: '4px' };
  const inp = { width: '100%', padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '13px', background: '#fff' };
  const card = { background: '#fff', padding: '16px 18px', borderRadius: '10px', boxShadow: '0 1px 4px rgba(15,23,42,0.06)', border: '1px solid #e2e8f0' };
  const filtered = registry.students.filter(s => (!facFilter || s.faculty_name === facFilter) && (stFilter === 'ALL' || (stFilter === 'CLEARED' && s.permit_status > 0) || (stFilter === 'HELD' && s.permit_status === 0)) && (!search || [s.full_name, s.reg_no, s.programme].join(' ').toLowerCase().includes(search.toLowerCase())));

  return (
    <div style={{ display: 'grid', gap: '14px' }}>
      <datalist id="dl-fac">{allFacs.map(v => <option key={v} value={v} />)}</datalist>
      <datalist id="dl-crs">{allCourses.map(v => <option key={v} value={v} />)}</datalist>
      <datalist id="dl-mc">{allMods.map(m => <option key={m.module_code} value={m.module_code}>{m.module_name}</option>)}</datalist>
      <datalist id="dl-mn">{allMods.map(m => <option key={m.module_name} value={m.module_name}>{m.module_code}</option>)}</datalist>
      <datalist id="dl-lec">{allLecs.map(v => <option key={v} value={v} />)}</datalist>
      <datalist id="dl-inv">{allInvigs.map(v => <option key={v} value={v} />)}</datalist>
      <datalist id="dl-ven">{allVenues.map(v => <option key={v} value={v} />)}</datalist>
      <datalist id="dl-tm">{allTimes.map(v => <option key={v} value={v} />)}</datalist>

      {msg && <div style={{ padding: '10px 14px', background: '#ecfdf5', color: '#065f46', border: '1px solid #a7f3d0', borderRadius: '8px', fontSize: '13px', fontWeight: '600', display: 'flex', justifyContent: 'space-between' }}><span>{msg}</span><button onClick={() => setMsg('')} style={{ background: 'none', border: 0, cursor: 'pointer', minHeight: 'auto' }}>x</button></div>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(175px,1fr))', gap: '12px' }}>
        <div style={{ ...card, borderLeft: '4px solid #091342' }}><small style={lbl}>Total Candidates</small><div style={{ fontSize: '22px', fontWeight: '800', color: '#091342' }}>{registry.students.length}</div></div>
        <div style={{ ...card, borderLeft: '4px solid #16a34a' }}><small style={lbl}>Cleared Permits</small><div style={{ fontSize: '22px', fontWeight: '800', color: '#16a34a' }}>{registry.students.filter(s => s.permit_status > 0).length}</div></div>
        <div style={{ ...card, borderLeft: '4px solid #dc2626' }}><small style={lbl}>Held / Suspended</small><div style={{ fontSize: '22px', fontWeight: '800', color: '#dc2626' }}>{registry.students.filter(s => s.permit_status === 0).length}</div></div>
        <div style={{ ...card, borderLeft: '4px solid #b59a3a' }}><small style={lbl}>Tuition Collected</small><div style={{ fontSize: '18px', fontWeight: '800', color: '#091342' }}>UGX {registry.students.reduce((a, x) => a + Number(x.amount_paid || 0), 0).toLocaleString()}</div></div>
      </div>

      <div style={{ ...card, padding: '10px 14px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {[['students', 'Permits & Candidates'], ['registry', 'Courses, Staff & Rooms'], ['reports', 'Hall Reports'], ['audit', 'Security Log']].map(([id, t]) => (
            <button key={id} onClick={() => setTab(id)} style={{ padding: '7px 13px', border: 0, borderRadius: '6px', cursor: 'pointer', background: tab === id ? '#091342' : '#f1f5f9', color: tab === id ? '#fff' : '#334155', fontWeight: '700', fontSize: '13px', minHeight: '34px' }}>{t}</button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          <button type="button" onClick={openFinancePortal} style={{ background: '#0f766e', color: '#fff', border: 0, padding: '7px 11px', borderRadius: '6px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', minHeight: '34px' }}>MoMo / Bank Finance</button>
          <button type="button" onClick={exportCsv} style={{ background: '#b59a3a', color: '#091342', border: 0, padding: '7px 11px', borderRadius: '6px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', minHeight: '34px' }}>Export CSV</button>
          <button type="button" onClick={() => setShowTheme(v => !v)} style={{ background: '#f8fafc', border: '1px solid #cbd5e1', padding: '7px 11px', borderRadius: '6px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', minHeight: '34px' }}>Theme</button>
        </div>
      </div>

      {showFinance && (() => {
        const st = registry.students.find(s => String(s.reg_no || '').toUpperCase() === String(selectedFinReg || finForm.reg_no || '').toUpperCase());
        const tot = st ? Number(st.total_fees || 1850000) : 0;
        const paid = st ? Number(st.amount_paid || 0) : 0;
        const bal = Math.max(0, tot - paid);
        const pct = tot > 0 ? Math.min(100, Math.round((paid / tot) * 100)) : 100;
        const ok = st ? Number(st.permit_status) > 0 : false;
        return (
          <div style={{ ...card, borderTop: '4px solid #0f766e', display: 'grid', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', borderBottom: '1px solid #e2e8f0', paddingBottom: '8px' }}>
              <div><h3 style={{ margin: 0, color: '#091342', fontSize: '16px' }}>MoMo &amp; Bank Student Tuition Ledger</h3><small style={{ color: '#475569' }}>Click any student to inspect Photo, Name, Reg No &amp; Tuition Status, or record a payment to auto-update eligibility.</small></div>
              <button type="button" onClick={() => setShowFinance(false)} style={{ background: '#f1f5f9', border: 0, padding: '6px 12px', borderRadius: '6px', fontWeight: '700', cursor: 'pointer', minHeight: '32px' }}>Close Finance</button>
            </div>
            {st && (
              <div style={{ display: 'flex', gap: '14px', alignItems: 'center', flexWrap: 'wrap', background: '#f8fafc', padding: '12px', borderRadius: '8px', border: '2px solid #091342' }}>
                {st.photo_url ? <img src={assetUrl(st.photo_url)} alt="" style={{ width: '74px', height: '84px', objectFit: 'cover', borderRadius: '6px', border: '2px solid #091342' }} /> : <div style={{ width: '74px', height: '84px', borderRadius: '6px', border: '2px solid #091342', background: '#e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px', fontWeight: '800' }}>NO PHOTO</div>}
                <div style={{ flex: 1, minWidth: '220px', fontSize: '13px', lineHeight: '1.6' }}>
                  <div style={{ fontSize: '15px', fontWeight: '900', color: '#091342' }}>{st.full_name}</div>
                  <div><b>Reg No:</b> {st.reg_no} | <b>Gender:</b> {st.gender || 'Male'} | <b>Course:</b> {st.programme}</div>
                  <div><b>Total Tuition:</b> UGX {tot.toLocaleString()} | <b style={{ color: '#15803d' }}>Paid: UGX {paid.toLocaleString()} ({pct}%)</b> | <b style={{ color: bal > 0 ? '#dc2626' : '#15803d' }}>Balance: UGX {bal.toLocaleString()}</b></div>
                  <div style={{ marginTop: '4px' }}><span style={{ padding: '2px 8px', borderRadius: '4px', fontWeight: '800', fontSize: '11px', background: ok ? '#dcfce7' : '#fee2e2', color: ok ? '#15803d' : '#dc2626' }}>{Number(st.permit_status) === 2 ? 'SPECIAL OVERRIDE' : ok ? 'ELIGIBLE / CLEARED' : 'HELD (BELOW ' + feePolicy.minPercent + '%)'}</span></div>
                </div>
              </div>
            )}
            <form onSubmit={recordAutoPayment} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: '8px', background: '#f0fdf4', padding: '10px', borderRadius: '8px', border: '1px solid #86efac', alignItems: 'end' }}>
              <div><label style={lbl}>Student Reg No *</label><input style={inp} list="dl-fin-students" placeholder="Select or Type Reg No" value={finForm.reg_no} onChange={e => { const v = e.target.value.toUpperCase(); setFinForm({ ...finForm, reg_no: v }); setSelectedFinReg(v); }} required /><datalist id="dl-fin-students">{registry.students.map(s => <option key={s.reg_no} value={s.reg_no}>{s.full_name}</option>)}</datalist></div>
              <div><label style={lbl}>Amount Paid (UGX) *</label><input style={inp} type="number" min={1} placeholder="e.g. 500000" value={finForm.amount} onChange={e => setFinForm({ ...finForm, amount: e.target.value })} required /></div>
              <div><label style={lbl}>Means of Payment *</label><select style={inp} value={finForm.provider} onChange={e => setFinForm({ ...finForm, provider: e.target.value })}><option value="MTN MoMo">MTN MoMo</option><option value="Airtel Money">Airtel Money</option><option value="SchoolPay">SchoolPay</option><option value="Stanbic Bank">Stanbic Bank</option><option value="Centenary Bank">Centenary Bank</option><option value="DFCU Bank">DFCU Bank</option></select></div>
              <div><label style={lbl}>Payment Date *</label><input style={inp} type="date" value={finForm.payment_date} onChange={e => setFinForm({ ...finForm, payment_date: e.target.value })} required /></div>
              <button type="submit" style={{ background: '#0f766e', color: '#fff', border: 0, padding: '9px 14px', borderRadius: '6px', fontWeight: '800', fontSize: '12px', cursor: 'pointer', minHeight: '36px' }}>Record Payment &amp; Auto-Update</button>
            </form>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', flexWrap: 'wrap', gap: '6px' }}>
                <strong style={{ fontSize: '13px', color: '#091342' }}>Click Any Student to Inspect Photo &amp; Tuition Status ({registry.students.length})</strong>
                <input style={{ ...inp, maxWidth: '240px', padding: '5px 8px' }} placeholder="Search student name or reg no..." value={finSearch} onChange={e => setFinSearch(e.target.value)} />
              </div>
              <div style={{ display: 'grid', gap: '6px', maxHeight: '210px', overflowY: 'auto' }}>
                {registry.students.filter(s => !finSearch || [s.full_name, s.reg_no].join(' ').toLowerCase().includes(finSearch.toLowerCase())).map(s => {
                  const sTot = Number(s.total_fees || 1850000), sPaid = Number(s.amount_paid || 0), sPct = sTot > 0 ? Math.min(100, Math.round((sPaid / sTot) * 100)) : 100, sOk = Number(s.permit_status) > 0, act = String(selectedFinReg).toUpperCase() === String(s.reg_no).toUpperCase();
                  return (
                    <div key={s.reg_no} onClick={() => { setSelectedFinReg(s.reg_no); setFinForm({ ...finForm, reg_no: s.reg_no }); }} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', padding: '8px 10px', borderRadius: '6px', border: act ? '2px solid #091342' : '1px solid #cbd5e1', background: act ? '#eff6ff' : '#fff', cursor: 'pointer', flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        {s.photo_url ? <img src={assetUrl(s.photo_url)} alt="" style={{ width: '36px', height: '42px', objectFit: 'cover', borderRadius: '4px', border: '1px solid #091342' }} /> : <div style={{ width: '36px', height: '42px', borderRadius: '4px', background: '#e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '9px', fontWeight: '700' }}>IMG</div>}
                        <div><div style={{ fontWeight: '800', fontSize: '13px', color: '#091342' }}>{s.full_name}</div><small style={{ color: '#475569' }}>{s.reg_no}</small></div>
                      </div>
                      <div style={{ fontSize: '12px', textAlign: 'right' }}><div><b>Paid:</b> UGX {sPaid.toLocaleString()} / {sTot.toLocaleString()} ({sPct}%)</div><span style={{ fontWeight: '800', color: sOk ? '#15803d' : '#dc2626' }}>{Number(s.permit_status) === 2 ? 'SPECIAL OVERRIDE' : sOk ? 'CLEARED' : 'HELD'}</span></div>
                    </div>
                  );
                })}
              </div>
            </div>
            <div>
              <strong style={{ fontSize: '13px', color: '#091342', display: 'block', marginBottom: '6px' }}>Recorded Payment Transactions History ({payLedger.length})</strong>
              <div style={{ display: 'grid', gap: '4px', maxHeight: '170px', overflowY: 'auto' }}>
                {payLedger.length === 0 ? <div style={{ padding: '10px', background: '#f8fafc', borderRadius: '6px', color: '#64748b', fontSize: '12px' }}>No MoMo or Bank payments recorded yet.</div> : payLedger.map((p, i) => (
                  <div key={p.tx_ref || i} onClick={() => setSelectedFinReg(p.reg_no)} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', padding: '7px 10px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '6px', fontSize: '12px', cursor: 'pointer' }}>
                    <div><b>{p.payment_date}</b> - <b>{p.full_name}</b> ({p.reg_no})</div>
                    <div><b>UGX {Number(p.amount || 0).toLocaleString()}</b> via <b>{p.provider}</b> ({p.tx_ref}) - <b style={{ color: Number(p.permit_status) > 0 ? '#15803d' : '#dc2626' }}>{Number(p.permit_status) > 0 ? 'CLEARED' : 'HELD'}</b></div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        );
      })()}
      {showFinance && (() => {
        const st = registry.students.find(s => String(s.reg_no || '').toUpperCase() === String(selectedFinReg || finForm.reg_no || '').toUpperCase());
        const tot = st ? Number(st.total_fees || 1850000) : 0, paid = st ? Number(st.amount_paid || 0) : 0, bal = Math.max(0, tot - paid);
        const pct = tot > 0 ? Math.min(100, Math.round((paid / tot) * 100)) : 100, ok = st ? Number(st.permit_status) > 0 : false;
        return (
          <div style={{ ...card, borderTop: '4px solid #0f766e', display: 'grid', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', borderBottom: '1px solid #e2e8f0', paddingBottom: '8px' }}>
              <div><h3 style={{ margin: 0, color: '#091342', fontSize: '16px' }}>MoMo &amp; Bank Student Tuition Ledger</h3><small style={{ color: '#475569' }}>Click any student to inspect Photo, Name, Reg No &amp; Tuition Status, or record a payment to auto-update eligibility.</small></div>
              <button type="button" onClick={() => setShowFinance(false)} style={{ background: '#f1f5f9', border: 0, padding: '6px 12px', borderRadius: '6px', fontWeight: '700', cursor: 'pointer', minHeight: '32px' }}>Close Finance</button>
            </div>
            {st && (
              <div style={{ display: 'flex', gap: '14px', alignItems: 'center', flexWrap: 'wrap', background: '#f8fafc', padding: '12px', borderRadius: '8px', border: '2px solid #091342' }}>
                {st.photo_url ? <img src={assetUrl(st.photo_url)} alt="" style={{ width: '74px', height: '84px', objectFit: 'cover', borderRadius: '6px', border: '2px solid #091342' }} /> : <div style={{ width: '74px', height: '84px', borderRadius: '6px', border: '2px solid #091342', background: '#e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px', fontWeight: '800' }}>NO PHOTO</div>}
                <div style={{ flex: 1, minWidth: '220px', fontSize: '13px', lineHeight: '1.6' }}>
                  <div style={{ fontSize: '15px', fontWeight: '900', color: '#091342' }}>{st.full_name}</div>
                  <div><b>Reg No:</b> {st.reg_no} | <b>Gender:</b> {st.gender || 'Male'} | <b>Course:</b> {st.programme}</div>
                  <div><b>Total Tuition:</b> UGX {tot.toLocaleString()} | <b style={{ color: '#15803d' }}>Paid: UGX {paid.toLocaleString()} ({pct}%)</b> | <b style={{ color: bal > 0 ? '#dc2626' : '#15803d' }}>Balance: UGX {bal.toLocaleString()}</b></div>
                  <div style={{ marginTop: '4px' }}><span style={{ padding: '2px 8px', borderRadius: '4px', fontWeight: '800', fontSize: '11px', background: ok ? '#dcfce7' : '#fee2e2', color: ok ? '#15803d' : '#dc2626' }}>{Number(st.permit_status) === 2 ? 'SPECIAL OVERRIDE' : ok ? 'ELIGIBLE / CLEARED' : 'HELD (BELOW ' + feePolicy.minPercent + '%)'}</span></div>
                </div>
              </div>
            )}
            <form onSubmit={recordAutoPayment} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: '8px', background: '#f0fdf4', padding: '10px', borderRadius: '8px', border: '1px solid #86efac', alignItems: 'end' }}>
              <div><label style={lbl}>Student Reg No *</label><input style={inp} list="dl-fin-students" placeholder="Select or Type Reg No" value={finForm.reg_no} onChange={e => { const v = e.target.value.toUpperCase(); setFinForm({ ...finForm, reg_no: v }); setSelectedFinReg(v); }} required /><datalist id="dl-fin-students">{registry.students.map(s => <option key={s.reg_no} value={s.reg_no}>{s.full_name}</option>)}</datalist></div>
              <div><label style={lbl}>Amount Paid (UGX) *</label><input style={inp} type="number" min={1} placeholder="e.g. 500000" value={finForm.amount} onChange={e => setFinForm({ ...finForm, amount: e.target.value })} required /></div>
              <div><label style={lbl}>Means of Payment *</label><select style={inp} value={finForm.provider} onChange={e => setFinForm({ ...finForm, provider: e.target.value })}><option value="MTN MoMo">MTN MoMo</option><option value="Airtel Money">Airtel Money</option><option value="SchoolPay">SchoolPay</option><option value="Stanbic Bank">Stanbic Bank</option><option value="Centenary Bank">Centenary Bank</option><option value="DFCU Bank">DFCU Bank</option></select></div>
              <div><label style={lbl}>Payment Date *</label><input style={inp} type="date" value={finForm.payment_date} onChange={e => setFinForm({ ...finForm, payment_date: e.target.value })} required /></div>
              <button type="submit" style={{ background: '#0f766e', color: '#fff', border: 0, padding: '9px 14px', borderRadius: '6px', fontWeight: '800', fontSize: '12px', cursor: 'pointer', minHeight: '36px' }}>Record Payment &amp; Auto-Update</button>
            </form>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', flexWrap: 'wrap', gap: '6px' }}>
                <strong style={{ fontSize: '13px', color: '#091342' }}>Click Any Student to Inspect Photo &amp; Tuition Status ({registry.students.length})</strong>
                <input style={{ ...inp, maxWidth: '240px', padding: '5px 8px' }} placeholder="Search student name or reg no..." value={finSearch} onChange={e => setFinSearch(e.target.value)} />
              </div>
              <div style={{ display: 'grid', gap: '6px', maxHeight: '210px', overflowY: 'auto' }}>
                {registry.students.filter(s => !finSearch || [s.full_name, s.reg_no].join(' ').toLowerCase().includes(finSearch.toLowerCase())).map(s => {
                  const sTot = Number(s.total_fees || 1850000), sPaid = Number(s.amount_paid || 0), sPct = sTot > 0 ? Math.min(100, Math.round((sPaid / sTot) * 100)) : 100, sOk = Number(s.permit_status) > 0, act = String(selectedFinReg).toUpperCase() === String(s.reg_no).toUpperCase();
                  return (
                    <div key={s.reg_no} onClick={() => { setSelectedFinReg(s.reg_no); setFinForm({ ...finForm, reg_no: s.reg_no }); }} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', padding: '8px 10px', borderRadius: '6px', border: act ? '2px solid #091342' : '1px solid #cbd5e1', background: act ? '#eff6ff' : '#fff', cursor: 'pointer', flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        {s.photo_url ? <img src={assetUrl(s.photo_url)} alt="" style={{ width: '36px', height: '42px', objectFit: 'cover', borderRadius: '4px', border: '1px solid #091342' }} /> : <div style={{ width: '36px', height: '42px', borderRadius: '4px', background: '#e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '9px', fontWeight: '700' }}>IMG</div>}
                        <div><div style={{ fontWeight: '800', fontSize: '13px', color: '#091342' }}>{s.full_name}</div><small style={{ color: '#475569' }}>{s.reg_no}</small></div>
                      </div>
                      <div style={{ fontSize: '12px', textAlign: 'right' }}><div><b>Paid:</b> UGX {sPaid.toLocaleString()} / {sTot.toLocaleString()} ({sPct}%)</div><span style={{ fontWeight: '800', color: sOk ? '#15803d' : '#dc2626' }}>{Number(s.permit_status) === 2 ? 'SPECIAL OVERRIDE' : sOk ? 'CLEARED' : 'HELD'}</span></div>
                    </div>
                  );
                })}
              </div>
            </div>
            <div>
              <strong style={{ fontSize: '13px', color: '#091342', display: 'block', marginBottom: '6px' }}>Recorded Payment Transactions History ({payLedger.length})</strong>
              <div style={{ display: 'grid', gap: '4px', maxHeight: '170px', overflowY: 'auto' }}>
                {payLedger.length === 0 ? <div style={{ padding: '10px', background: '#f8fafc', borderRadius: '6px', color: '#64748b', fontSize: '12px' }}>No MoMo or Bank payments recorded yet.</div> : payLedger.map((p, i) => (
                  <div key={p.tx_ref || i} onClick={() => setSelectedFinReg(p.reg_no)} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', padding: '7px 10px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '6px', fontSize: '12px', cursor: 'pointer' }}>
                    <div><b>{p.payment_date}</b> - <b>{p.full_name}</b> ({p.reg_no})</div>
                    <div><b>UGX {Number(p.amount || 0).toLocaleString()}</b> via <b>{p.provider}</b> ({p.tx_ref}) - <b style={{ color: Number(p.permit_status) > 0 ? '#15803d' : '#dc2626' }}>{Number(p.permit_status) > 0 ? 'CLEARED' : 'HELD'}</b></div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        );
      })()}
      {showTheme && (
        <div style={{ ...card, display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
          <strong style={{ fontSize: '13px' }}>Permit Colors:</strong>
          {[['White', '#ffffff', '#091342'], ['Ivory', '#fefce8', '#854d0e'], ['Sky', '#e0f2fe', '#075985'], ['Mint', '#dcfce7', '#166534']].map(([n, bg, bd]) => (
            <button key={n} type="button" onClick={() => saveTheme({ ...theme, bgColor: bg, borderColor: bd })} style={{ background: bg, color: bd, border: '1.5px solid ' + bd, padding: '4px 10px', borderRadius: '6px', fontSize: '12px', fontWeight: '700', minHeight: '30px' }}>{n}</button>
          ))}
          <input value={theme.permitTitle} onChange={e => saveTheme({ ...theme, permitTitle: e.target.value })} style={{ ...inp, maxWidth: '240px' }} />
        </div>
      )}
      {tab === 'students' && (
        <div style={{ display: 'grid', gap: '14px' }}>
          <div style={{ ...card, padding: '10px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            <span style={{ fontSize: '13px', fontWeight: '700', color: '#091342' }}>Clearance Rule: <b style={{ color: '#16a34a' }}>{feePolicy.phaseName} ({feePolicy.minPercent}%)</b></span>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
              {[['Mod 1 (60%)', 'MODULE ONE EXAMS', 60], ['Mod 2 (80%)', 'MODULE TWO EXAMS', 80], ['Finals (100%)', 'FINAL EXAMS', 100]].map(([l, ph, pct]) => (
                <button key={l} type="button" onClick={() => applyPolicy(ph, pct)} style={{ background: Number(feePolicy.minPercent) === pct ? '#091342' : '#f1f5f9', color: Number(feePolicy.minPercent) === pct ? '#fde047' : '#091342', border: '1px solid #cbd5e1', padding: '4px 9px', borderRadius: '6px', fontSize: '12px', fontWeight: '700', minHeight: '30px' }}>{l}</button>
              ))}
              <input type="number" min={0} max={100} value={feePolicy.minPercent} onChange={e => setFeePolicy({ ...feePolicy, minPercent: e.target.value })} style={{ ...inp, width: '60px', padding: '4px 6px', minHeight: '30px' }} />
              <button type="button" onClick={() => applyPolicy(feePolicy.phaseName, feePolicy.minPercent)} style={{ background: '#16a34a', color: '#fff', border: 0, padding: '4px 10px', borderRadius: '6px', fontSize: '12px', fontWeight: '700', minHeight: '30px' }}>Apply</button>
            </div>
          </div>
          <form onSubmit={saveBulkModules} style={{ ...card, gridColumn: '1 / -1', display: 'grid', gap: '10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <h3 style={{ margin: 0, fontSize: '15px', color: '#091342' }}>Batch Register &amp; Schedule Modules ({bulkMods.length} Row{bulkMods.length > 1 ? 's' : ''})</h3>
              <button type="button" onClick={() => setBulkMods([...bulkMods, { module_code: '', module_name: '', lecturer_name: '', invigilator_name: '', exam_date: bulkMods[0]?.exam_date || '', exam_time: '09:00 AM - 12:00 PM', venue: 'MAIN HALL A' }])} style={{ background: '#0f766e', color: '#fff', border: 0, padding: '6px 12px', borderRadius: '6px', fontSize: '12px', fontWeight: '700', minHeight: '32px' }}>+ Add Another Module Row</button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <input style={inp} list="dl-fac" placeholder="Select or Type Faculty *" value={module.faculty_name} onChange={e => setModule({ ...module, faculty_name: e.target.value })} required />
              <input style={inp} list="dl-crs" placeholder="Select or Type Course / Programme *" value={module.course_name} onChange={e => setModule({ ...module, course_name: e.target.value })} required />
            </div>
            {bulkMods.map((bm, idx) => (
              <div key={idx} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(145px,1fr))', gap: '6px', padding: '8px', background: '#f8fafc', borderRadius: '6px', border: '1px solid #cbd5e1', alignItems: 'center' }}>
                <input style={inp} list="dl-mc" placeholder="Code (Select/Type)" value={bm.module_code} onChange={e => { const v = e.target.value.toUpperCase(); const m = allMods.find(x => x.module_code === v); const cp = [...bulkMods]; cp[idx] = { ...bm, module_code: v, module_name: m?.module_name || bm.module_name }; setBulkMods(cp); }} required />
                <input style={inp} list="dl-mn" placeholder="Module Name (Select/Type)" value={bm.module_name} onChange={e => { const v = e.target.value; const m = allMods.find(x => x.module_name === v); const cp = [...bulkMods]; cp[idx] = { ...bm, module_name: v, module_code: m?.module_code || bm.module_code }; setBulkMods(cp); }} required />
                <input style={inp} list="dl-lec" placeholder="Lecturer (Select/Type)" value={bm.lecturer_name} onChange={e => { const cp = [...bulkMods]; cp[idx] = { ...bm, lecturer_name: e.target.value }; setBulkMods(cp); }} />
                <input style={inp} list="dl-inv" placeholder="Invigilator (Select/Type)" value={bm.invigilator_name} onChange={e => { const cp = [...bulkMods]; cp[idx] = { ...bm, invigilator_name: e.target.value }; setBulkMods(cp); }} />
                <input style={inp} type="date" value={bm.exam_date} onChange={e => { const cp = [...bulkMods]; cp[idx] = { ...bm, exam_date: e.target.value }; setBulkMods(cp); }} required />
                <input style={inp} list="dl-tm" placeholder="Time" value={bm.exam_time} onChange={e => { const cp = [...bulkMods]; cp[idx] = { ...bm, exam_time: e.target.value }; setBulkMods(cp); }} />
                <div style={{ display: 'flex', gap: '4px' }}>
                  <input style={inp} list="dl-ven" placeholder="Room" value={bm.venue} onChange={e => { const cp = [...bulkMods]; cp[idx] = { ...bm, venue: e.target.value.toUpperCase() }; setBulkMods(cp); }} />
                  {bulkMods.length > 1 && <button type="button" onClick={() => setBulkMods(bulkMods.filter((_, j) => j !== idx))} style={{ background: '#fee2e2', color: '#991b1b', border: 0, borderRadius: '6px', padding: '0 8px', fontWeight: '700', minHeight: '34px' }}>x</button>}
                </div>
              </div>
            ))}
            <button type="submit" style={{ background: '#091342', color: '#fff', border: 0, borderRadius: '6px', fontWeight: '700', padding: '10px' }}>Save All Modules ({bulkMods.length})</button>
          </form>
          {showReg && (
            <form onSubmit={saveBatchStudents} style={{ ...card, borderTop: '4px solid #091342', display: 'grid', gap: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', borderBottom: '1px solid #e2e8f0', paddingBottom: '8px' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '15px', color: '#091342' }}>Batch Candidate Registration ({batchStudents.length} Student{batchStudents.length > 1 ? 's' : ''})</h3>
                  <small style={{ color: '#64748b' }}>Set shared Faculty, Programme &amp; Exam Paper once, then add multiple student rows below.</small>
                </div>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button type="button" onClick={() => setBatchStudents([...batchStudents, { reg_no: '', full_name: '', amount_paid: student.total_fees || 1850000, gender: 'Male', photo_url: '', _prev: '' }])} style={{ background: '#0f766e', color: '#fff', border: 0, padding: '6px 12px', borderRadius: '6px', fontSize: '12px', fontWeight: '700', minHeight: '32px' }}>+ Add Student Row</button>
                  <button type="button" onClick={() => setShowReg(false)} style={{ background: '#f1f5f9', border: 0, padding: '6px 10px', borderRadius: '6px', fontSize: '12px', fontWeight: '700', minHeight: '32px' }}>Close</button>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(175px,1fr))', gap: '8px', background: '#f8fafc', padding: '10px', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                <div><label style={lbl}>Shared Faculty *</label><input style={inp} list="dl-fac" placeholder="Faculty" value={student.faculty_name} onChange={e => { const v = e.target.value; setStudent({ ...student, faculty_name: v }); autoFillCourseModules(v, student.programme); }} required /></div>
                <div><label style={lbl}>Shared Programme *</label><input style={inp} list="dl-crs" placeholder="Course" value={student.programme} onChange={e => { const v = e.target.value; setStudent({ ...student, programme: v }); autoFillCourseModules(student.faculty_name, v); }} required /></div>
                <div><label style={lbl}>Tuition Billed (UGX)</label><input style={inp} type="number" value={student.total_fees} onChange={e => setStudent({ ...student, total_fees: e.target.value })} /></div>
                <div><label style={lbl}>Module Code</label><input style={inp} list="dl-mc" placeholder="Select/Type" value={student.quick_module_code} onChange={e => { const v = e.target.value.toUpperCase(); const m = allMods.find(x => x.module_code === v); setStudent({ ...student, quick_module_code: v, quick_module_name: m?.module_name || student.quick_module_name, quick_lecturer: m?.lecturer_name || student.quick_lecturer, quick_invigilator: m?.invigilator_name || student.quick_invigilator, quick_venue: m?.venue || student.quick_venue }); }} /></div>
                <div><label style={lbl}>Module Name</label><input style={inp} list="dl-mn" placeholder="Select/Type" value={student.quick_module_name} onChange={e => setStudent({ ...student, quick_module_name: e.target.value })} /></div>
                <div><label style={lbl}>Lecturer</label><input style={inp} list="dl-lec" placeholder="Select/Type" value={student.quick_lecturer} onChange={e => setStudent({ ...student, quick_lecturer: e.target.value })} /></div>
                <div><label style={lbl}>Invigilator</label><input style={inp} list="dl-inv" placeholder="Select/Type" value={student.quick_invigilator} onChange={e => setStudent({ ...student, quick_invigilator: e.target.value })} /></div>
                <div><label style={lbl}>Exam Room</label><input style={inp} list="dl-ven" placeholder="MAIN HALL A" value={student.quick_venue} onChange={e => setStudent({ ...student, quick_venue: e.target.value.toUpperCase() })} /></div>
              </div>

                            <div style={{ background: '#f8fafc', padding: '10px', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <span style={{ fontSize: '11px', fontWeight: '800', color: '#091342' }}>ASSIGNED EXAM PAPERS / MODULES ({batchPapers.length} Paper{batchPapers.length > 1 ? 's' : ''})</span>
                  <button type="button" onClick={() => setBatchPapers([...batchPapers, { module_code: '', module_name: '', lecturer_name: '', invigilator_name: '', exam_date: '2026-12-15', exam_time: '09:00 AM - 12:00 PM', venue: 'MAIN HALL A' }])} style={{ background: '#091342', color: '#fde047', border: 0, padding: '5px 11px', borderRadius: '5px', fontSize: '11px', fontWeight: '700', cursor: 'pointer', minHeight: 'auto' }}>+ Add Another Exam Paper</button>
                </div>
                {batchPapers.map((bp, pidx) => (
                  <div key={pidx} style={{ display: 'grid', gridTemplateColumns: '1fr 1.5fr 1fr 1fr 1fr 0.9fr auto', gap: '6px', marginBottom: '6px' }}>
                    <input style={inp} list="dl-mc" placeholder="Module Code" value={bp.module_code} onChange={e => { const v = e.target.value.toUpperCase(); const m = allMods.find(x => x.module_code === v); const cp = [...batchPapers]; cp[pidx] = { ...bp, module_code: v, module_name: m?.module_name || bp.module_name, lecturer_name: m?.lecturer_name || bp.lecturer_name, invigilator_name: m?.invigilator_name || bp.invigilator_name, venue: m?.venue || bp.venue, exam_date: m?.exam_date ? String(m.exam_date).slice(0, 10) : bp.exam_date }; setBatchPapers(cp); }} />
                    <input style={inp} list="dl-mn" placeholder="Module Title" value={bp.module_name} onChange={e => { const cp = [...batchPapers]; cp[pidx] = { ...bp, module_name: e.target.value }; setBatchPapers(cp); }} />
                    <input style={inp} list="dl-lec" placeholder="Lecturer" value={bp.lecturer_name} onChange={e => { const cp = [...batchPapers]; cp[pidx] = { ...bp, lecturer_name: e.target.value }; setBatchPapers(cp); }} />
                    <input style={inp} list="dl-inv" placeholder="Invigilator" value={bp.invigilator_name} onChange={e => { const cp = [...batchPapers]; cp[pidx] = { ...bp, invigilator_name: e.target.value }; setBatchPapers(cp); }} />
                    <input style={inp} type="date" value={bp.exam_date} onChange={e => { const cp = [...batchPapers]; cp[pidx] = { ...bp, exam_date: e.target.value }; setBatchPapers(cp); }} />
                    <input style={inp} list="dl-ven" placeholder="Room" value={bp.venue} onChange={e => { const cp = [...batchPapers]; cp[pidx] = { ...bp, venue: e.target.value.toUpperCase() }; setBatchPapers(cp); }} />
                    {batchPapers.length > 1 && <button type="button" onClick={() => setBatchPapers(batchPapers.filter((_, j) => j !== pidx))} style={{ background: '#fee2e2', color: '#dc2626', border: 0, borderRadius: '4px', padding: '0 8px', fontWeight: 'bold', cursor: 'pointer', minHeight: 'auto' }}>X</button>}
                  </div>
                ))}
              </div>
              {batchStudents.map((bs, idx) => (
                <div key={idx} style={{ display: 'grid', gridTemplateColumns: '46px repeat(auto-fit,minmax(165px,1fr))', gap: '8px', padding: '8px', background: '#fff', borderRadius: '6px', border: '1px solid #cbd5e1', alignItems: 'center' }}>
                  <div style={{ width: '42px', height: '48px', borderRadius: '5px', border: '1.5px solid #091342', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f1f5f9', fontSize: '9px', fontWeight: '700' }}>
                    {(bs._prev || bs.photo_url) ? <img src={bs._prev || assetUrl(bs.photo_url)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : '#' + (idx + 1)}
                  </div>
                  <input style={inp} placeholder="Reg No (e.g. 26/08/BSE/U/0051) *" value={bs.reg_no} onChange={e => { const cp = [...batchStudents]; cp[idx] = { ...bs, reg_no: e.target.value.toUpperCase() }; setBatchStudents(cp); }} required />
                                    <input style={inp} placeholder="Candidate Full Name *" value={bs.full_name} onChange={e => { const cp = [...batchStudents]; cp[idx] = { ...bs, full_name: e.target.value.toUpperCase() }; setBatchStudents(cp); }} required />
                  <select style={inp} value={bs.gender || 'Male'} onChange={e => { const cp = [...batchStudents]; cp[idx] = { ...bs, gender: e.target.value }; setBatchStudents(cp); }}><option value="Male">Male</option><option value="Female">Female</option></select>
                  <input style={inp} type="number" placeholder="Amount Paid (UGX)" value={bs.amount_paid} onChange={e => { const cp = [...batchStudents]; cp[idx] = { ...bs, amount_paid: e.target.value }; setBatchStudents(cp); }} />
                  <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                    <label style={{ flex: 1, textAlign: 'center', padding: '7px 6px', background: '#091342', color: '#fff', borderRadius: '6px', fontSize: '11px', fontWeight: '700', cursor: 'pointer' }}>Upload Photo<input type="file" accept="image/*" onChange={e => uploadRowPhoto(e, idx)} style={{ display: 'none' }} /></label>
                    {batchStudents.length > 1 && <button type="button" onClick={() => setBatchStudents(batchStudents.filter((_, j) => j !== idx))} style={{ background: '#fee2e2', color: '#991b1b', border: 0, borderRadius: '6px', padding: '0 9px', fontWeight: '700', minHeight: '34px' }}>x</button>}
                  </div>
                </div>
              ))}

              <button type="submit" style={{ width: '100%', padding: '11px', background: '#091342', color: '#fff', border: 0, borderRadius: '6px', fontWeight: '700', fontSize: '14px' }}>Confirm &amp; Issue All {batchStudents.length} Permit{batchStudents.length > 1 ? 's' : ''}</button>
            </form>
          )}
          <div style={card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <h3 style={{ margin: 0, fontSize: '15px', color: '#091342' }}>Saved & Registered Students ({filtered.length} of {registry.students.length})</h3>
                <button type="button" onClick={() => { setShowReg(v => { if (!v) autoFillCourseModules(student.faculty_name, student.programme); return !v; }); }} style={{ background: '#091342', color: '#fde047', border: 0, padding: '6px 12px', borderRadius: '6px', fontSize: '12px', fontWeight: '700', minHeight: '32px' }}>{showReg ? 'Hide Form' : '+ Add / Register Student'}</button>
              </div>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                <input placeholder="Search..." value={search} onChange={e => setSearch(e.target.value)} style={{ ...inp, width: '165px', minHeight: '32px' }} />
                <select value={facFilter} onChange={e => setFacFilter(e.target.value)} style={{ ...inp, width: '160px', minHeight: '32px' }}><option value="">All Faculties</option>{allFacs.map(f => <option key={f} value={f}>{f}</option>)}</select>
                <select value={stFilter} onChange={e => setStFilter(e.target.value)} style={{ ...inp, width: '120px', minHeight: '32px' }}><option value="ALL">All Status</option><option value="CLEARED">Cleared</option><option value="HELD">Held</option></select>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(210px,1fr))', gap: '8px', marginBottom: '12px' }}>
  {[...new Set(registry.students.map(s => s.faculty_name || 'Unassigned Faculty'))].map(fn => {
    const grp = registry.students.filter(s => (s.faculty_name || 'Unassigned Faculty') === fn);
    const clr = grp.filter(s => s.permit_status > 0).length;
    const paidSum = grp.reduce((a, x) => a + Number(x.amount_paid || 0), 0);
    return (
      <div key={fn} onClick={() => setFacFilter(facFilter === fn ? '' : fn)} style={{ padding: '10px 12px', borderRadius: '8px', border: facFilter === fn ? '2px solid #091342' : '1px solid #cbd5e1', background: facFilter === fn ? '#eff6ff' : '#f8fafc', cursor: 'pointer' }}>
        <div style={{ fontSize: '12px', fontWeight: '800', color: '#091342' }}>{fn}</div>
        <div style={{ fontSize: '11px', color: '#475569', marginTop: '3px' }}>Students: <b>{grp.length}</b> • Cleared: <b style={{ color: '#16a34a' }}>{clr}</b> • Held: <b style={{ color: '#dc2626' }}>{grp.length - clr}</b></div>
        <div style={{ fontSize: '11px', fontWeight: '700', color: '#0f766e', marginTop: '2px' }}>Paid: UGX {paidSum.toLocaleString()}</div>
      </div>
    );
  })}
</div>
<div style={{ overflowX: 'auto' }}>
<table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead><tr style={{ background: '#091342', color: '#fff', fontSize: '11px', textTransform: 'uppercase', textAlign: 'left' }}>{['#', 'Candidate & Gender', 'Faculty & Programme', 'Tuition & Progress', 'Permit Status', 'Assigned Modules', 'Manage (Add / Edit / Remove)'].map(h => <th key={h} style={{ padding: '9px 8px' }}>{h}</th>)}</tr></thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr><td colSpan={7} style={{ padding: '18px', textAlign: 'center', color: '#64748b' }}>No students match the current filter. Click <b>+ Add / Register Student</b> above to add candidates.</td></tr>
                ) : filtered.map((s, sIdx) => {
                  const b = Number(s.total_fees || 1850000), p = Number(s.amount_paid || 0), bal = Math.max(0, b - p), pct = b > 0 ? Math.min(100, Math.round((p / b) * 100)) : 100;
                  const stPapers = registry.papers.filter(x => String(x.reg_no || '').trim().toUpperCase() === String(s.reg_no || '').trim().toUpperCase());
                  return (
                    <tr key={s.reg_no} style={{ borderBottom: '1px solid #e2e8f0', background: sIdx % 2 === 0 ? '#fff' : '#f8fafc' }}><td style={{ padding: '8px', fontWeight: '800', color: '#091342' }}>{sIdx + 1}</td>
                      <td style={{ padding: '8px' }}><div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>{s.photo_url ? <img src={assetUrl(s.photo_url)} alt="" style={{ width: '40px', height: '46px', objectFit: 'cover', borderRadius: '4px', border: '1.5px solid #091342' }} /> : <div style={{ width: '40px', height: '46px', background: '#f1f5f9', borderRadius: '4px', border: '1px dashed #94a3b8', fontSize: '9px', fontWeight: '700', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>NO PHOTO</div>}<div><b style={{ color: '#091342' }}>{s.full_name}</b><br /><small style={{ fontWeight: '700', color: '#334155' }}>{s.reg_no}</small><br /><span style={{ fontSize: '10px', background: '#eff6ff', color: '#1e3a8a', padding: '1px 6px', borderRadius: '4px', fontWeight: '700' }}>{s.gender || 'Male'}</span></div></div></td>
                      <td style={{ padding: '8px' }}><b>{s.programme}</b><br /><small style={{ color: '#475569' }}>{s.faculty_name}</small><br /><small style={{ color: '#64748b' }}>{s.academic_year || '2026/2027'} • {s.year_of_study || 'Year 1'}</small></td>
                      <td style={{ padding: '8px', minWidth: '145px' }}><div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', marginBottom: '3px' }}><b>{pct}% Paid</b><span>UGX {p.toLocaleString()}</span></div><div style={{ width: '100%', height: '6px', background: '#e2e8f0', borderRadius: '99px', overflow: 'hidden' }}><div style={{ width: pct + '%', height: '100%', background: pct >= 60 ? '#16a34a' : '#dc2626' }} /></div><small style={{ color: bal > 0 ? '#dc2626' : '#15803d', fontWeight: '700' }}>Bal: UGX {bal.toLocaleString()}</small></td>
                      <td style={{ padding: '8px' }}><span style={{ padding: '4px 9px', borderRadius: '99px', fontSize: '11px', fontWeight: '800', background: s.permit_status === 2 ? '#fef9c3' : s.permit_status === 1 ? '#dcfce7' : '#fee2e2', color: s.permit_status === 2 ? '#854d0e' : s.permit_status === 1 ? '#166534' : '#991b1b' }}>{s.permit_status === 2 ? 'OVERRIDE' : s.permit_status === 1 ? 'CLEARED' : 'HELD'}</span></td>
                      <td style={{ padding: '8px' }}>{stPapers.length === 0 ? <small style={{ color: '#94a3b8' }}>No papers yet</small> : stPapers.map((x, idx) => <div key={x.id || idx} style={{ fontSize: '11.5px', marginBottom: '2px' }}><b>{x.module_code}</b> - {x.module_name} <small style={{ color: '#475569' }}>({String(x.exam_date || '').slice(0, 10)} | {x.venue})</small></div>)}</td>
                      <td style={{ padding: '8px' }}><div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}><button onClick={() => setPreviewStudent(s)} style={{ background: '#091342', color: '#fff', border: 0, padding: '5px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: '700', minHeight: '28px', cursor: 'pointer' }}>Permit</button><button onClick={() => { setConfirmEdit(false); setEditModal({ ...s, gender: s.gender && s.gender !== 'M / F' ? s.gender : 'Male' }); }} style={{ background: '#e2e8f0', color: '#0f172a', border: 0, padding: '5px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: '700', minHeight: '28px', cursor: 'pointer' }}>Edit / Modules</button><button onClick={async () => { const nx = s.permit_status === 1 ? 0 : 1; await apiRequest('/api/admin/students/' + encodeURIComponent(s.reg_no), { token, method: 'PUT', body: JSON.stringify({ ...s, permit_status: nx, fees_cleared: nx, has_hold: nx === 0 ? 1 : 0 }) }); load(); }} style={{ background: s.permit_status === 0 ? '#16a34a' : '#f59e0b', color: '#fff', border: 0, padding: '5px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: '700', minHeight: '28px', cursor: 'pointer' }}>{s.permit_status === 0 ? 'Clear' : 'Hold'}</button><button onClick={async () => { if (!window.confirm('Remove ' + s.full_name + ' (' + s.reg_no + ') from saved students?')) return; try { const del = new Set(JSON.parse(localStorage.getItem('seeta_deleted_regs') || '[]')); del.add(String(s.reg_no || '').trim().toUpperCase()); localStorage.setItem('seeta_deleted_regs', JSON.stringify([...del])); } catch {} await apiRequest('/api/admin/students/' + encodeURIComponent(s.reg_no), { token, method: 'DELETE' }); setRegistry(prev => syncAndCacheRegistry({ ...prev, students: prev.students.filter(x => x.reg_no !== s.reg_no), papers: prev.papers.filter(x => x.reg_no !== s.reg_no) })); setMsg('Removed ' + s.full_name + ' from saved students.'); load(); }} style={{ background: '#dc2626', color: '#fff', border: 0, padding: '5px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: '700', minHeight: '28px', cursor: 'pointer' }}>Remove</button></div></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
</div>
          </div>
        </div>
      )}
      {tab === 'registry' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(270px,1fr))', gap: '14px' }}>
          <form onSubmit={e => { e.preventDefault(); post('/api/admin/faculties', faculty); }} style={{ ...card, display: 'grid', gap: '8px' }}>
            <h3 style={{ margin: 0, fontSize: '15px' }}>Faculties</h3>
            <input style={inp} list="dl-fac" placeholder="Faculty Name" value={faculty.faculty_name} onChange={e => setFaculty({ ...faculty, faculty_name: e.target.value })} required />
            <input style={inp} placeholder="Dean Name" value={faculty.dean_name} onChange={e => setFaculty({ ...faculty, dean_name: e.target.value })} />
            <button style={{ background: '#091342', color: '#fff', border: 0, borderRadius: '6px' }}>Save Faculty</button>
          </form>
          <form onSubmit={e => { e.preventDefault(); post('/api/admin/lecturers', lecturer); }} style={{ ...card, display: 'grid', gap: '8px' }}>
            <h3 style={{ margin: 0, fontSize: '15px' }}>Lecturers</h3>
            <input style={inp} list="dl-lec" placeholder="Lecturer Name" value={lecturer.lecturer_name} onChange={e => setLecturer({ ...lecturer, lecturer_name: e.target.value })} required />
            <input style={inp} list="dl-fac" placeholder="Faculty" value={lecturer.faculty_name} onChange={e => setLecturer({ ...lecturer, faculty_name: e.target.value })} required />
            <input style={inp} list="dl-crs" placeholder="Course" value={lecturer.courses_assigned} onChange={e => setLecturer({ ...lecturer, courses_assigned: e.target.value })} />
            <button style={{ background: '#091342', color: '#fff', border: 0, borderRadius: '6px' }}>Save Lecturer</button>
          </form>
          <form onSubmit={e => { e.preventDefault(); post('/api/admin/staff', { ...invigForm, role: 'INVIGILATOR' }); setInvigForm({ full_name: '', username: '', password: '', security_pin: '8888' }); }} style={{ ...card, display: 'grid', gap: '8px' }}>
            <h3 style={{ margin: 0, fontSize: '15px' }}>Invigilators</h3>
            <input style={inp} list="dl-inv" placeholder="Invigilator Name" value={invigForm.full_name} onChange={e => setInvigForm({ ...invigForm, full_name: e.target.value })} required />
            <input style={inp} placeholder="Username (optional)" value={invigForm.username} onChange={e => setInvigForm({ ...invigForm, username: e.target.value })} />
            <input style={inp} placeholder="Password" value={invigForm.password} onChange={e => setInvigForm({ ...invigForm, password: e.target.value })} />
            <button style={{ background: '#091342', color: '#fff', border: 0, borderRadius: '6px' }}>Save Invigilator</button>
          </form>
        </div>
      )}

      {tab === 'reports' && <div style={card}><h3 style={{ marginTop: 0 }}>Hall Reports ({registry.reports.length})</h3>{registry.reports.map((r, i) => <div key={i} style={{ padding: '6px 0', borderBottom: '1px solid #eee', fontSize: '13px' }}><b>{r.module_code}</b> ({r.venue}) - Invigilator: {r.invigilator_name} | Present: {r.present_count}, Absent: {r.absent_count}</div>)}</div>}
      {tab === 'audit' && <div style={card}><h3 style={{ marginTop: 0 }}>Security Log ({liveAudit.length})</h3>{liveAudit.map((l, i) => <div key={i} style={{ padding: '6px 0', borderBottom: '1px solid #eee', fontSize: '13px' }}><b>{l.reg_no}</b> - {l.result} ({l.venue}) [{l.qr_token}]</div>)}</div>}
      {editModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: '14px' }}>
          <form onSubmit={async e => {
            e.preventDefault();
            if (!confirmEdit) { setConfirmEdit(true); return; }
            await apiRequest('/api/admin/students/' + encodeURIComponent(editModal.reg_no), { token, method: 'PUT', body: JSON.stringify(editModal) });
            if (editModal._newCode && editModal._newName) {
              await apiRequest('/api/admin/permits/' + encodeURIComponent(editModal.reg_no) + '/papers', { token, method: 'POST', body: JSON.stringify({ faculty_name: editModal.faculty_name, course_name: editModal.programme, module_code: editModal._newCode, module_name: editModal._newName, lecturer_name: editModal._newLec || '', invigilator_name: editModal._newInv || '', exam_date: editModal._newDate || '2026-12-15', exam_time: editModal._newTime || '09:00 AM - 12:00 PM', venue: editModal._newRoom || 'MAIN HALL A' }) });
            }
            setEditModal(null); setMsg('All student permit details, photo & exams saved.'); load();
          }} style={{ ...card, maxWidth: '640px', width: '100%', maxHeight: '92vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', borderBottom: '1px solid #e2e8f0', paddingBottom: '8px' }}>
              <div><h3 style={{ margin: 0, color: '#091342' }}>{confirmEdit ? 'Confirm All Permit Updates' : 'Edit Full Student & Exam Permit'}</h3><small>{editModal.reg_no}</small></div>
              {(editModal._prev || editModal.photo_url) && <img src={editModal._prev || assetUrl(editModal.photo_url)} alt="Student" style={{ width: '74px', height: '84px', objectFit: 'cover', borderRadius: '6px', border: '2px solid #091342' }} />}
            </div>
            {!confirmEdit ? (
              <div style={{ display: 'grid', gap: '10px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  <div><label style={lbl}>Full Name</label><input style={inp} value={editModal.full_name} onChange={e => setEditModal({ ...editModal, full_name: e.target.value.toUpperCase() })} required /></div>
                  <div><label style={lbl}>Gender</label><select style={inp} value={editModal.gender || 'Male'} onChange={e => setEditModal({ ...editModal, gender: e.target.value })}><option value="Male">Male</option><option value="Female">Female</option></select></div>
                  <div><label style={lbl}>Faculty (Select or Type)</label><input style={inp} list="dl-fac" value={editModal.faculty_name} onChange={e => setEditModal({ ...editModal, faculty_name: e.target.value })} /></div>
                  <div><label style={lbl}>Programme (Select or Type)</label><input style={inp} list="dl-crs" value={editModal.programme} onChange={e => setEditModal({ ...editModal, programme: e.target.value })} /></div>
                  <div><label style={lbl}>Academic Year</label><input style={inp} value={editModal.academic_year || '2026/2027'} onChange={e => setEditModal({ ...editModal, academic_year: e.target.value })} /></div>
                  <div><label style={lbl}>Trimester &amp; Year</label><div style={{ display: 'flex', gap: '4px' }}><select style={inp} value={editModal.trimester || 'Trimester I'} onChange={e => setEditModal({ ...editModal, trimester: e.target.value })}><option>Trimester I</option><option>Trimester II</option><option>Trimester III</option></select><select style={inp} value={editModal.year_of_study || 'Year 1'} onChange={e => setEditModal({ ...editModal, year_of_study: e.target.value })}><option>Year 1</option><option>Year 2</option><option>Year 3</option><option>Year 4</option></select></div></div>
                  <div><label style={lbl}>Total Tuition (UGX)</label><input style={inp} type="number" value={editModal.total_fees} onChange={e => setEditModal({ ...editModal, total_fees: e.target.value })} /></div>
                  <div><label style={lbl}>Amount Paid (UGX)</label><input style={inp} type="number" value={editModal.amount_paid} onChange={e => setEditModal({ ...editModal, amount_paid: e.target.value })} /></div>
                  <div><label style={lbl}>Permit Status</label><select style={inp} value={editModal.permit_status} onChange={e => setEditModal({ ...editModal, permit_status: Number(e.target.value) })}><option value={1}>CLEARED (Eligible)</option><option value={2}>SPECIAL OVERRIDE</option><option value={0}>HELD / SUSPENDED</option></select></div>
                  <div><label style={lbl}>Upload / Replace Photo</label><input style={inp} type="file" accept="image/*" onChange={e => uploadPhoto(e, setEditModal, editModal)} /></div>
                </div>
                <div style={{ background: '#f8fafc', padding: '10px', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                  <div style={{ fontSize: '11px', fontWeight: '800', color: '#091342', marginBottom: '6px' }}>ASSIGNED EXAMS ON PERMIT (ADD OR REMOVE MULTIPLE MODULES)</div>                  <button type="button" onClick={async () => {
                    if (!editModal._newCode && !editModal._newName) { setMsg('Enter Module Code or Module Name first.'); return; }
                    await apiRequest('/api/admin/permits/' + encodeURIComponent(editModal.reg_no) + '/papers', { token, method: 'POST', body: JSON.stringify({ faculty_name: editModal.faculty_name, course_name: editModal.programme, module_code: (editModal._newCode || ('MOD-' + Math.floor(100 + Math.random() * 900))).toUpperCase(), module_name: editModal._newName || editModal._newCode, lecturer_name: editModal._newLec || '', invigilator_name: editModal._newInv || '', exam_date: editModal._newDate || '2026-12-15', exam_time: editModal._newTime || '09:00 AM - 12:00 PM', venue: editModal._newRoom || 'MAIN HALL A' }) });
                    setEditModal({ ...editModal, _newCode: '', _newName: '', _newLec: '', _newInv: '', _newRoom: 'MAIN HALL A' });
                    setMsg('Module added to student permit.');
                    load();
                  }} style={{ background: '#0f766e', color: '#fff', border: 0, padding: '6px 12px', borderRadius: '6px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', marginTop: '6px' }}>+ Add This Module to Permit Now</button>
                                    {registry.papers.filter(p => String(p.reg_no || '').trim().toUpperCase() === String(editModal.reg_no || '').trim().toUpperCase()).map(p => (
                    <div key={p.id} style={{ background: '#fff', padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1', marginTop: '6px' }}>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(125px,1fr))', gap: '5px' }}>
                        <input style={inp} defaultValue={p.module_code} placeholder="Module Code" onBlur={async e => { const v = e.target.value.trim().toUpperCase(); if (v && v !== p.module_code) { await apiRequest('/api/admin/permits/papers/' + p.id, { token, method: 'PUT', body: JSON.stringify({ ...p, module_code: v }) }); load(); } }} />
                        <input style={inp} defaultValue={p.module_name} placeholder="Module Name" onBlur={async e => { const v = e.target.value.trim(); if (v && v !== p.module_name) { await apiRequest('/api/admin/permits/papers/' + p.id, { token, method: 'PUT', body: JSON.stringify({ ...p, module_name: v }) }); load(); } }} />
                        <input style={inp} list="dl-lec" defaultValue={p.lecturer_name} placeholder="Lecturer" onBlur={async e => { await apiRequest('/api/admin/permits/papers/' + p.id, { token, method: 'PUT', body: JSON.stringify({ ...p, lecturer_name: e.target.value.trim() }) }); load(); }} />
                        <input style={inp} list="dl-inv" defaultValue={p.invigilator_name} placeholder="Invigilator" onBlur={async e => { await apiRequest('/api/admin/permits/papers/' + p.id, { token, method: 'PUT', body: JSON.stringify({ ...p, invigilator_name: e.target.value.trim() }) }); load(); }} />
                        <input style={inp} type="date" defaultValue={String(p.exam_date || '').slice(0, 10)} onChange={async e => { await apiRequest('/api/admin/permits/papers/' + p.id, { token, method: 'PUT', body: JSON.stringify({ ...p, exam_date: e.target.value }) }); load(); }} />
                        <input style={inp} list="dl-tm" defaultValue={p.exam_time} placeholder="Time" onBlur={async e => { await apiRequest('/api/admin/permits/papers/' + p.id, { token, method: 'PUT', body: JSON.stringify({ ...p, exam_time: e.target.value.trim() }) }); load(); }} />
                        <input style={inp} list="dl-ven" defaultValue={p.venue} placeholder="Room" onBlur={async e => { await apiRequest('/api/admin/permits/papers/' + p.id, { token, method: 'PUT', body: JSON.stringify({ ...p, venue: e.target.value.trim().toUpperCase() }) }); load(); }} />
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px' }}>
                        <small style={{ color: '#475569' }}>Edit any field above — auto-saves immediately</small>
                        <button type="button" onClick={async () => { await apiRequest('/api/admin/permits/papers/' + p.id, { token, method: 'DELETE' }); setMsg('Module removed from permit.'); load(); }} style={{ color: '#dc2626', background: 'none', border: 0, fontWeight: 'bold', fontSize: '11px', cursor: 'pointer', minHeight: 'auto' }}>Remove Module</button>
                      </div>
                    </div>
                  ))}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(125px,1fr))', gap: '6px', marginTop: '8px' }}>
                    <input style={inp} list="dl-mc" placeholder="+ New Module Code" value={editModal._newCode || ''} onChange={e => { const v = e.target.value.toUpperCase(); const m = allMods.find(x => x.module_code === v); setEditModal({ ...editModal, _newCode: v, _newName: m?.module_name || editModal._newName, _newLec: m?.lecturer_name || editModal._newLec, _newInv: m?.invigilator_name || editModal._newInv, _newRoom: m?.venue || editModal._newRoom }); }} />
                    <input style={inp} list="dl-mn" placeholder="New Module Name" value={editModal._newName || ''} onChange={e => setEditModal({ ...editModal, _newName: e.target.value })} />
                    <input style={inp} list="dl-lec" placeholder="Lecturer" value={editModal._newLec || ''} onChange={e => setEditModal({ ...editModal, _newLec: e.target.value })} />
                    <input style={inp} list="dl-inv" placeholder="Invigilator" value={editModal._newInv || ''} onChange={e => setEditModal({ ...editModal, _newInv: e.target.value })} />
                    <input style={inp} type="date" value={editModal._newDate || '2026-12-15'} onChange={e => setEditModal({ ...editModal, _newDate: e.target.value })} />
                    <input style={inp} list="dl-tm" placeholder="Exam Time" value={editModal._newTime || '09:00 AM - 12:00 PM'} onChange={e => setEditModal({ ...editModal, _newTime: e.target.value })} />
                    <input style={inp} list="dl-ven" placeholder="Room" value={editModal._newRoom || 'MAIN HALL A'} onChange={e => setEditModal({ ...editModal, _newRoom: e.target.value.toUpperCase() })} />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '8px' }}>
                    <button type="button" onClick={async () => {
                      if (editModal._newCode || editModal._newName) {
                        await apiRequest('/api/admin/permits/' + encodeURIComponent(editModal.reg_no) + '/papers', { token, method: 'POST', body: JSON.stringify({ faculty_name: editModal.faculty_name, course_name: editModal.programme, module_code: (editModal._newCode || ('MOD-' + Math.floor(100 + Math.random() * 900))).toUpperCase(), module_name: editModal._newName || editModal._newCode, lecturer_name: editModal._newLec || '', invigilator_name: editModal._newInv || '', exam_date: editModal._newDate || '2026-12-15', exam_time: editModal._newTime || '09:00 AM - 12:00 PM', venue: editModal._newRoom || 'MAIN HALL A' }) });
                      }
                      const targetStudent = { ...editModal };
                      setEditModal(null);
                      setMsg('New Exam Permit generated for ' + targetStudent.full_name + '!');
                      await load();
                      setPreviewStudent(targetStudent);
                    }} style={{ background: '#16a34a', color: '#fff', border: 0, padding: '8px 14px', borderRadius: '6px', fontSize: '12px', fontWeight: '800', cursor: 'pointer' }}>Save Modules & Generate New Permit Now</button>
                  </div>
                </div>
              </div>
            ) : (
              <div style={{ fontSize: '13px', lineHeight: '1.7', background: '#f0fdf4', padding: '12px', borderRadius: '8px' }}>
                <div><b>Candidate:</b> {editModal.full_name} ({editModal.reg_no}) • <b>Gender:</b> {editModal.gender}</div>
                <div><b>Programme:</b> {editModal.programme} — {editModal.faculty_name} ({editModal.academic_year})</div>
                <div><b>Tuition:</b> UGX {Number(editModal.amount_paid || 0).toLocaleString()} / {Number(editModal.total_fees || 0).toLocaleString()}</div>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '12px' }}>
              <button type="button" onClick={() => setEditModal(null)} style={{ background: '#e2e8f0', border: 0, padding: '7px 12px', borderRadius: '6px' }}>Cancel</button>
              <button type="submit" style={{ background: confirmEdit ? '#16a34a' : '#091342', color: '#fff', border: 0, padding: '7px 14px', borderRadius: '6px', fontWeight: '700' }}>{confirmEdit ? 'Confirm & Save All' : 'Review Updates'}</button>
            </div>
          </form>
        </div>
      )}

            {previewStudent && (() => {
        const pvPapers = registry.papers.filter(x => String(x.reg_no || '').trim().toUpperCase() === String(previewStudent.reg_no || '').trim().toUpperCase());
        return (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: '16px' }}>
            <div style={{ ...card, maxWidth: '820px', width: '100%', maxHeight: '92vh', overflowY: 'auto', border: '3px double ' + theme.borderColor, background: theme.bgColor }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', borderBottom: '1.5px solid ' + theme.borderColor, paddingBottom: '8px' }}>
                <div>
                  <h3 style={{ margin: 0, color: '#091342' }}>SEETA UNIVERSITY — {theme.permitTitle}</h3>
                  <div style={{ fontSize: '13px', marginTop: '4px' }}><b>Name:</b> {previewStudent.full_name} &nbsp;|&nbsp; <b>Reg No:</b> {previewStudent.reg_no} &nbsp;|&nbsp; <b>Gender:</b> {previewStudent.gender && previewStudent.gender !== 'M / F' ? previewStudent.gender : 'Male'}</div>
                  <div style={{ fontSize: '12px', color: '#334155', marginTop: '2px' }}><b>Faculty:</b> {previewStudent.faculty_name} &nbsp;|&nbsp; <b>Programme:</b> {previewStudent.programme} &nbsp;|&nbsp; <b>Academic Year:</b> {previewStudent.academic_year || '2026/2027'}</div>
                </div>
                {previewStudent.photo_url && <img src={assetUrl(previewStudent.photo_url)} alt="" style={{ width: '78px', height: '90px', objectFit: 'cover', borderRadius: '4px', border: '2px solid #091342' }} />}
              </div>
              <div style={{ fontWeight: '900', fontSize: '13px', color: '#091342', marginBottom: '6px', textAlign: 'center' }}>REGISTERED MODULES ({pvPapers.length} PAPER{pvPapers.length === 1 ? '' : 'S'})</div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px', marginBottom: '12px', background: 'rgba(255,255,255,0.7)' }}>
                <thead><tr style={{ background: 'rgba(9,19,66,0.08)' }}><th style={{ padding: '6px 8px', border: '1px solid #091342', textAlign: 'left' }}>Module Code &amp; Name</th><th style={{ padding: '6px 8px', border: '1px solid #091342' }}>Lecturer</th><th style={{ padding: '6px 8px', border: '1px solid #091342' }}>Invigilator</th><th style={{ padding: '6px 8px', border: '1px solid #091342' }}>Status</th><th style={{ padding: '6px 8px', border: '1px solid #091342' }}>Date, Time &amp; Room</th></tr></thead>
                <tbody>
                  {pvPapers.length === 0 ? (
                    <tr><td colSpan={5} style={{ padding: '10px', border: '1px solid #091342', textAlign: 'center', fontStyle: 'italic' }}>No modules assigned yet.</td></tr>
                  ) : pvPapers.map((p, idx) => (
                    <tr key={p.id || idx}>
                      <td style={{ padding: '6px 8px', border: '1px solid #091342', fontWeight: '700' }}>{p.module_code ? `${p.module_code} - ` : ''}{p.module_name}</td>
                      <td style={{ padding: '6px 8px', border: '1px solid #091342', textAlign: 'center' }}>{p.lecturer_name || 'Assigned'}</td>
                      <td style={{ padding: '6px 8px', border: '1px solid #091342', textAlign: 'center' }}>{p.invigilator_name || 'Assigned'}</td>
                      <td style={{ padding: '6px 8px', border: '1px solid #091342', textAlign: 'center', fontWeight: '700', color: p.paper_type === 'RETAKE' ? '#b91c1c' : '#15803d' }}>{p.paper_type === 'RETAKE' ? 'Retake' : 'Normal Progress'}</td>
                      <td style={{ padding: '6px 8px', border: '1px solid #091342', textAlign: 'center' }}>{String(p.exam_date || '').slice(0, 10)} {p.exam_time ? `(${p.exam_time})` : ''} | {p.venue || 'MAIN HALL'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ textAlign: 'center' }}>
                  <QRCodeCanvas value={formatPermitQrText(previewStudent, pvPapers)} size={116} />
                  <div style={{ fontSize: '9px', fontWeight: '800', marginTop: '3px' }}>UNIFIED VERIFICATION QR</div>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button type="button" onClick={() => window.print()} style={{ background: '#16a34a', color: '#fff', border: 0, padding: '8px 14px', borderRadius: '6px', fontWeight: '700' }}>Print Permit</button>
                  <button type="button" onClick={() => setPreviewStudent(null)} style={{ background: '#091342', color: '#fff', border: 0, padding: '8px 14px', borderRadius: '6px', fontWeight: '700' }}>Close</button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}