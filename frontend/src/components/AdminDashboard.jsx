import React, { useState, useEffect } from 'react';
import { apiRequest, assetUrl } from '../api'; import { QRCodeCanvas } from 'qrcode.react';

export default function AdminDashboard({ token }) {
  const [tab, setTab] = useState('students');
  const [registry, setRegistry] = useState({ faculties: [], lecturers: [], invigilators: [], modules: [], students: [], papers: [], reports: [], logs: [] });
  const [msg, setMsg] = useState('');
  const [student, setStudent] = useState({ reg_no: '', full_name: '', email: '', faculty_name: '', programme: 'BSc. Software Engineering', total_fees: 1850000, amount_paid: 1850000, photo_url: '', trimester: 'Trimester I', year_of_study: 'Year 1', course_duration: '3 Years', year_joined: '2025', academic_year: '2025/2026', study_mode: 'Day', campus: 'Main Campus - Mukono', seat_number: '', selectedModuleIds: [] });
  const [faculty, setFaculty] = useState({ faculty_name: '', dean_name: '' });
  const [lecturer, setLecturer] = useState({ lecturer_name: '', faculty_name: '', email: '', courses_assigned: '' });
  const [staff, setStaff] = useState({ username: '', full_name: '', password: '', security_pin: '', role: 'INVIGILATOR' }); const [invigForm, setInvigForm] = useState({ full_name: '', username: '', password: '', security_pin: '8888' }); const allInvigilators = [...new Map([{username:'INVIGILATOR',full_name:'Invigilator Default'},...registry.invigilators].map(i=>[i.full_name,i])).values()]; const allLecturers = [...new Map([...registry.lecturers.map(l=>[l.lecturer_name,l])]).values()];
  const [module, setModule] = useState({ faculty_name: '', course_name: '', module_code: '', module_name: '', lecturer_name: '', invigilator_name: '', exam_date: '', exam_time: '', venue: '', paper_type: 'NORMAL' });
  const [studentSearch, setStudentSearch] = useState('');
  const [moduleSearch, setModuleSearch] = useState('');
  const [facultyFilter, setFacultyFilter] = useState(''); const [customCourses, setCustomCourses] = useState(['BSc. Software Engineering','BSc. Computer Science','Bachelor of Information Technology','Bachelor of Business Administration','Bachelor of Accounting and Finance','Bachelor of Laws (LLB)','Bachelor of Science in Nursing','Bachelor of Education']); const defaultFaculties = ['Faculty of Engineering and Technology','Faculty of Business and Management','Faculty of Computing and Information Science','Faculty of Education and Humanities','Faculty of Health Sciences','Faculty of Law and Governance']; const allFaculties = [...new Map([...defaultFaculties.map((name,i)=>({faculty_id:'def-'+i,faculty_name:name,dean_name:''})), ...registry.faculties].map(f=>[f.faculty_name,f])).values()]; const allCourses = [...new Set([...customCourses, ...registry.modules.map(m=>m.course_name), ...registry.students.map(s=>s.programme)].filter(Boolean))];
  const [liveAudit, setLiveAudit] = useState([]); const [previewStudent, setPreviewStudent] = useState(null); const [paperModal, setPaperModal] = useState(null); const [studentModal, setStudentModal] = useState(null);

  const load = () => apiRequest('/api/admin/registry', { token }).then(setRegistry).catch(error => setMsg(error.message));
  useEffect(() => { load(); }, [token]);

  const post = async (url, body) => {
    try {
      const route = url.startsWith('http') ? new URL(url).pathname : url;
      const d = await apiRequest(route, { token, method: 'POST', body: JSON.stringify(body) });
      setMsg(d.message || 'Completed'); if (route.endsWith('/staff') && (body.role === 'INVIGILATOR' || !body.role) && body.full_name) { setRegistry(r => ({ ...r, invigilators: r.invigilators.some(x => x.full_name === body.full_name) ? r.invigilators : [...r.invigilators, { username: body.username || 'INV_' + Date.now(), full_name: body.full_name }] })); } if (route.endsWith('/lecturers') && body.lecturer_name) { setRegistry(r => ({ ...r, lecturers: r.lecturers.some(x => x.lecturer_name === body.lecturer_name) ? r.lecturers : [...r.lecturers, { lecturer_id: Date.now(), lecturer_name: body.lecturer_name, faculty_name: body.faculty_name || '', email: body.email || '', courses_assigned: body.courses_assigned || '' }] })); } if (route.endsWith('/students') && body.reg_no && body.full_name) { const cleared = Number(body.amount_paid || 0) >= Number(body.total_fees || 0) ? 1 : 0; setRegistry(r => ({ ...r, students: [{ ...body, reg_no: String(body.reg_no).trim().toUpperCase(), full_name: String(body.full_name).trim().toUpperCase(), fees_cleared: cleared, permit_status: body.has_hold ? 0 : cleared }, ...r.students.filter(x => x.reg_no !== String(body.reg_no).trim().toUpperCase())] })); } if (route.endsWith('/faculties') && body.faculty_name) { setRegistry(r => ({ ...r, faculties: r.faculties.some(x => x.faculty_name === body.faculty_name) ? r.faculties : [...r.faculties, { faculty_id: Date.now(), faculty_name: body.faculty_name, dean_name: body.dean_name || '' }] })); }
      await load();
    } catch (error) { setMsg(error.message); }
  };

  const uploadPhoto = async (e) => {
    if (!e.target.files[0]) return;
    const fd = new FormData(); fd.append('photo', e.target.files[0]);
    try {
      const d = await apiRequest('/api/admin/upload-photo', { token, method: 'POST', body: fd });
      if (d.photoUrl) { setStudent(s => ({ ...s, photo_url: d.photoUrl })); setMsg('Student photo uploaded.'); }
    } catch (error) { setMsg(error.message); }
  };

  const editPaper = (p) => setPaperModal({ mode: 'EDIT', id: p.id, regNo: p.reg_no, faculty_name: p.faculty_name || '', course_name: p.course_name || '', module_code: p.module_code || '', module_name: p.module_name || '', lecturer_name: p.lecturer_name || '', invigilator_name: p.invigilator_name || '', exam_date: p.exam_date ? String(p.exam_date).slice(0,10) : '', exam_time: p.exam_time || '', venue: p.venue || '', paper_type: p.paper_type || 'NORMAL' }); const _oldEditPaper = async (p) => {
    const next = {
      faculty_name: prompt('Faculty name', p.faculty_name), course_name: prompt('Course / programme', p.course_name), module_code: prompt('Module code', p.module_code),
      module_name: prompt('Module name', p.module_name), lecturer_name: prompt('Lecturer name', p.lecturer_name), invigilator_name: prompt('Invigilator name', p.invigilator_name),
      exam_date: prompt('Exam date (YYYY-MM-DD)', p.exam_date?.slice(0, 10)), exam_time: prompt('Exam time', p.exam_time), venue: prompt('Exam venue', p.venue), paper_type: prompt('Paper Type (NORMAL or RETAKE)', p.paper_type || 'NORMAL')
    };
    if (!next.module_name) return;
    try {
      const d = await apiRequest('/api/admin/permits/papers/' + p.id, { token, method: 'PUT', body: JSON.stringify(next) });
      setMsg(d.message); await load();
    } catch (error) { setMsg(error.message); }
  };

  const addPaper = (regNo) => { const st = registry.students.find(x => x.reg_no === regNo); setPaperModal({ mode: 'ADD', regNo, faculty_name: st?.faculty_name || '', course_name: st?.programme || '', module_code: '', module_name: '', lecturer_name: '', invigilator_name: '', exam_date: '', exam_time: '', venue: '', paper_type: 'NORMAL' }); }; const _oldAddPaper = async (regNo) => {
    const p = {
      faculty_name: prompt('Faculty name'), course_name: prompt('Course / programme'), module_code: prompt('Module code'), module_name: prompt('Module name'),
      lecturer_name: prompt('Lecturer name'), invigilator_name: prompt('Invigilator name'), exam_date: prompt('Exam date (YYYY-MM-DD)'), exam_time: prompt('Exam time'), venue: prompt('Exam venue'), paper_type: prompt('Paper Type (NORMAL or RETAKE)', 'NORMAL')
    };
    if (!p.module_name) return;
    try {
      const d = await apiRequest('/api/admin/permits/' + encodeURIComponent(regNo) + '/papers', { token, method: 'POST', body: JSON.stringify(p) });
      setMsg(d.message); await load();
    } catch (error) { setMsg(error.message); }
  };

  const removePaper = async (id) => {
    if (!confirm('Remove this paper from the permit?')) return;
    try { await apiRequest('/api/admin/permits/papers/' + id, { token, method: 'DELETE' }); load(); }
    catch (error) { setMsg(error.message); }
  };

  const editStudent = (s) => setStudentModal({ ...s, trimester: s.trimester || 'Trimester I', year_of_study: s.year_of_study || 'Year 1', course_duration: s.course_duration || '3 Years', year_joined: s.year_joined || '2025' }); const _oldEditStudent = async (s) => {
    const next = { ...s, full_name: prompt('Student full name', s.full_name), email: prompt('Email', s.email), faculty_name: prompt('Faculty', s.faculty_name), programme: prompt('Programme', s.programme), trimester: prompt('Trimester', s.trimester || 'Trimester I'), year_of_study: prompt('Year of Study', s.year_of_study || 'Year 1'), course_duration: prompt('Course Duration', s.course_duration || '3 Years'), year_joined: prompt('Year Joined Campus', s.year_joined || '2025'), total_fees: prompt('Total fees', s.total_fees), amount_paid: prompt('Amount paid', s.amount_paid), course_registered: s.course_registered, has_hold: s.has_hold };
    if (!next.full_name) return;
    try {
      const result = await apiRequest('/api/admin/students/' + encodeURIComponent(s.reg_no), { token, method: 'PUT', body: JSON.stringify(next) });
      setMsg(result.message); await load();
    } catch (error) { setMsg(error.message); }
  };

  const action = async (regNo, act) => {
    try {
      const result = await apiRequest('/api/admin/students/' + encodeURIComponent(regNo) + '/action', { token, method: 'PUT', body: JSON.stringify({ action: act }) });
      setMsg(result.message); await load();
    } catch (error) { setMsg(error.message); }
  };

  const downloadCSV = (filename, headers, rows) => {
    const escape = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const csv = [headers.map(escape).join(','), ...rows.map(row => row.map(escape).join(','))].join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url; link.download = filename; link.click(); URL.revokeObjectURL(url);
  };

  const exportAttendance = () => {
    const rows = registry.students.flatMap(student => {
      const papers = registry.papers.filter(paper => paper.reg_no === student.reg_no);
      return (papers.length ? papers : [{ module_code: '', module_name: '', exam_date: '', exam_time: '', venue: '', paper_type: 'NORMAL' }]).map(paper => [student.reg_no, student.full_name, student.faculty_name, student.programme, paper.module_code, paper.module_name, paper.exam_date ? String(paper.exam_date).slice(0,10) : '', paper.exam_time || '', paper.venue || '', student.permit_status === 2 ? 'PROVISIONAL OVERRIDE' : student.permit_status === 1 ? 'CLEARED' : 'BLOCKED']);
    });
    downloadCSV('seeta-attendance.csv', ['Registration Number','Student Name','Faculty','Programme','Module Code','Module Name','Exam Date','Exam Time','Venue','Permit Status'], rows);
  };

  const exportReports = () => downloadCSV('seeta-registrar-reports.csv', ['Invigilator','Faculty','Module Code','Module Name','Venue','Exam Date','Present','Absent','Malpractice','Remarks'], registry.reports.map(report => [report.invigilator_name, report.faculty_name, report.module_code, report.module_name, report.venue, report.exam_date ? String(report.exam_date).slice(0,10) : '', report.present_count, report.absent_count, report.malpractice_notes, report.general_remarks]));

  const exportAudit = () => downloadCSV('seeta-scan-audit.csv', ['Timestamp','Registration Number','Venue','Result','QR Token'], liveAudit.map(log => [log.scan_time, log.reg_no, log.venue, log.result, log.qr_token]));

  const importStudentsCSV = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const lines = (await file.text()).split(/\r?\n/).filter(line => line.trim());
      if (lines.length < 2) throw new Error('CSV must include a header row and at least one student.');
      const headers = lines[0].split(',').map(value => value.trim().replace(/^"|"$/g, '').toLowerCase());
      const students = lines.slice(1).map(line => {
        const values = line.match(/("[^"]*(?:""[^"]*)*"|[^,]+)/g)?.map(value => value.replace(/^"|"$/g, '').replace(/""/g, '"').trim()) || [];
        const row = {}; headers.forEach((header,index) => { row[header]=values[index] || ''; });
        return { reg_no: row.reg_no || row.registration_number || row.regno, full_name: row.full_name || row.name, email: row.email, faculty_name: row.faculty_name || row.faculty, programme: row.programme, total_fees: row.total_fees || row.totalfees || 1850000, amount_paid: row.amount_paid || row.amountpaid || 0, photo_url: row.photo_url || '' };
      });
      const result = await apiRequest('/api/admin/students/import', { token, method:'POST', body:JSON.stringify({ students }) });
      setMsg(result.message); await load();
    } catch (error) { setMsg(error.message); }
  };

  const printReport = (report) => {
    const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
    const win = window.open('', '_blank');
    if (!win) { setMsg('Allow popups to print reports.'); return; }
    win.document.write(`<html><head><title>Exam Attendance Report</title></head><body><h2>SEETA UNIVERSITY - EXAMINATION REPORT</h2><p><b>Invigilator:</b> ${escapeHtml(report.invigilator_name)}</p><p><b>Faculty:</b> ${escapeHtml(report.faculty_name)}</p><p><b>Module:</b> ${escapeHtml(report.module_code)} - ${escapeHtml(report.module_name)}</p><p><b>Venue:</b> ${escapeHtml(report.venue)}</p><p><b>Exam date:</b> ${escapeHtml(String(report.exam_date).slice(0,10))}</p><p><b>Present:</b> ${escapeHtml(report.present_count)}</p><p><b>Absent:</b> ${escapeHtml(report.absent_count)}</p><p><b>Malpractice:</b> ${escapeHtml(report.malpractice_notes)}</p><p><b>Remarks:</b> ${escapeHtml(report.general_remarks)}</p><script>print()<\/script></body></html>`); win.document.close();
  };

  const tabs = [['students','Students & Permits'],['registry','Faculties, Lecturers & Modules'],['reports','Attendance Reports'],['audit','Live Scan Audit Log']];
  const totalStudents = registry.students.length;
  const clearedStudents = registry.students.filter(student => student.permit_status === 1 || student.permit_status === 2).length;
  const blockedStudents = registry.students.filter(student => student.permit_status === 0).length;
  const today = new Date().toISOString().slice(0,10);
  const verifiedToday = liveAudit.filter(log => log.result === 'APPROVED' && String(log.scan_time || '').slice(0,10) === today).length;
  const filteredStudents = registry.students.filter(student => (!facultyFilter || student.faculty_name === facultyFilter) && (!studentSearch || [student.full_name,student.reg_no,student.programme].join(' ').toLowerCase().includes(studentSearch.toLowerCase())));
  const filteredModules = registry.modules.filter(module => !moduleSearch || [module.module_code,module.module_name,module.course_name,module.venue].join(' ').toLowerCase().includes(moduleSearch.toLowerCase()));

  return (
    <div>
      {msg && <div style={{ padding: '10px', marginBottom: '12px', background: '#dcfce7', color: '#14532d', borderRadius: '5px', fontWeight: 'bold' }}>{msg}</div>}
      <div className="no-print" style={{ display: 'flex', gap: '8px', marginBottom: '16px', flexWrap: 'wrap' }}>
        {tabs.map(([id,label]) => <button key={id} onClick={() => { setTab(id); load(); }} style={{ padding: '9px 14px', border: 0, borderRadius: '5px', cursor: 'pointer', background: tab === id ? '#091342' : '#e2e8f0', color: tab === id ? '#fff' : '#091342', fontWeight: 'bold' }}>{label}</button>)}
      </div>

      {tab === 'students' && <div style={{ display: 'grid', gap: '16px' }}>
        <form onSubmit={e => { e.preventDefault(); post('/api/admin/students', student); }} style={{ background: '#fff', padding: '18px', borderRadius: '8px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: '8px' }}>
          <h3 style={{ gridColumn: '1/-1', margin: 0 }}>Register Student & Assign Modules</h3>
          <input placeholder="Registration Number" value={student.reg_no} onChange={e => setStudent({...student, reg_no:e.target.value})} required />
          <input placeholder="Full Name" value={student.full_name} onChange={e => setStudent({...student, full_name:e.target.value})} required />
          <input placeholder="Email" value={student.email} onChange={e => setStudent({...student, email:e.target.value})} />
          <select value={student.faculty_name} onChange={e => setStudent({...student, faculty_name:e.target.value})} required><option value="">Select Faculty</option>{allFaculties.map(f => <option key={f.faculty_id || f.faculty_name} value={f.faculty_name}>{f.faculty_name}</option>)}</select>
          <select value={student.programme} onChange={e => { if (e.target.value === '__NEW__') { const c = prompt('Enter new Course / Programme name:'); if (c) { setCustomCourses(prev=>[...new Set([...prev,c])]); setStudent({...student, programme:c}); } } else setStudent({...student, programme:e.target.value}); }}><option value=''>Select Course / Programme</option>{allCourses.map(c=><option key={c} value={c}>{c}</option>)}<option value='__NEW__'>+ Add New Course / Programme...</option></select>
          <input type="number" placeholder="Total fees" value={student.total_fees} onChange={e => setStudent({...student,total_fees:e.target.value})} />
          <input type="number" placeholder="Amount paid" value={student.amount_paid} onChange={e => setStudent({...student,amount_paid:e.target.value})} />
          <select value={student.trimester||'Trimester I'} onChange={e=>setStudent({...student,trimester:e.target.value})}><option>Trimester I</option><option>Trimester II</option><option>Trimester III</option></select><select value={student.year_of_study||'Year 1'} onChange={e=>setStudent({...student,year_of_study:e.target.value})}><option>Year 1</option><option>Year 2</option><option>Year 3</option><option>Year 4</option><option>Year 5</option></select><select value={student.course_duration||'3 Years'} onChange={e=>setStudent({...student,course_duration:e.target.value})}><option>2 Years</option><option>3 Years</option><option>4 Years</option><option>5 Years</option></select><input placeholder='Year Joined (e.g. 2025)' value={student.year_joined||''} onChange={e=>setStudent({...student,year_joined:e.target.value})} /><select value={student.academic_year||'2025/2026'} onChange={e=>setStudent({...student,academic_year:e.target.value})}><option>2025/2026</option><option>2026/2027</option><option>2027/2028</option></select><select value={student.study_mode||'Day'} onChange={e=>setStudent({...student,study_mode:e.target.value})}><option>Day</option><option>Weekend</option><option>Evening</option><option>Distance</option></select><select value={student.campus||'Main Campus - Mukono'} onChange={e=>setStudent({...student,campus:e.target.value})}><option>Main Campus - Mukono</option><option>Kampala Campus</option></select><input placeholder='Exam Seat No (e.g. HALL-A12)' value={student.seat_number||''} onChange={e=>setStudent({...student,seat_number:e.target.value})} /><select multiple value={student.selectedModuleIds} onChange={e => setStudent({...student, selectedModuleIds:[...e.target.selectedOptions].map(o=>o.value)})} style={{ minHeight: '75px' }}>{registry.modules.map(m => <option key={m.module_id} value={m.module_id}>{m.module_code} - {m.module_name}</option>)}</select>
          <input type="file" accept="image/*" onChange={uploadPhoto} />
          {student.photo_url && <img src={assetUrl(student.photo_url)} alt="Student" style={{ width:'70px',height:'80px',objectFit:'cover' }} />}
          <button style={{ gridColumn: '1/-1', padding:'10px', background:'#091342', color:'#fff', border:0, borderRadius:'5px', fontWeight:'bold' }}>Register Student</button>
        </form>

        <div style={{ background:'#fff', padding:'18px', borderRadius:'8px', overflowX:'auto' }}>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',gap:'8px',marginBottom:'10px'}}><h3 style={{margin:0}}>Saved Students & Examination Permits ({registry.students.length})</h3><div style={{display:'flex',gap:'8px',flexWrap:'wrap'}}><label style={{background:'#f8fafc',border:'1px solid #cbd5e1',padding:'6px 10px',borderRadius:'4px',fontSize:'12px',cursor:'pointer',fontWeight:'bold'}}>Import CSV<input type='file' accept='.csv' onChange={importStudentsCSV} style={{display:'none'}} /></label><button type='button' onClick={exportAttendance} style={{background:'#f8fafc',border:'1px solid #cbd5e1',padding:'6px 10px',borderRadius:'4px',fontSize:'12px',cursor:'pointer',fontWeight:'bold'}}>Export Attendance CSV</button><input placeholder='Search saved students...' value={studentSearch} onChange={e=>setStudentSearch(e.target.value)} style={{padding:'6px 10px',borderRadius:'4px',border:'1px solid #cbd5e1'}} /><select value={facultyFilter} onChange={e=>setFacultyFilter(e.target.value)} style={{padding:'6px 10px',borderRadius:'4px',border:'1px solid #cbd5e1'}}><option value=''>All Faculties</option>{allFaculties.map(f=><option key={f.faculty_name} value={f.faculty_name}>{f.faculty_name}</option>)}</select></div></div>
          <table style={{ width:'100%', borderCollapse:'collapse', fontSize:'13px' }}><thead><tr style={{ background:'#f8f5e6' }}>{['Student','Faculty','Status','Papers','Actions'].map(h => <th key={h} style={{padding:'8px',border:'1px solid #ddd'}}>{h}</th>)}</tr></thead><tbody>
          {registry.students.filter(s => (!facultyFilter || s.faculty_name === facultyFilter) && (!studentSearch || [s.full_name,s.reg_no,s.programme].join(' ').toLowerCase().includes(studentSearch.toLowerCase()))).map(s => <tr key={s.reg_no}><td style={{padding:'8px',border:'1px solid #ddd'}}><b>{s.full_name}</b><br />{s.reg_no}</td><td style={{padding:'8px',border:'1px solid #ddd'}}>{s.faculty_name}</td><td style={{padding:'8px',border:'1px solid #ddd'}}>{s.permit_status === 2 ? 'SPECIAL OVERRIDE' : s.permit_status === 1 ? 'ELIGIBLE' : 'SUSPENDED'}</td><td style={{padding:'8px',border:'1px solid #ddd'}}>{registry.papers.filter(p=>p.reg_no===s.reg_no).map(p => <div key={p.id}><b>{p.module_code}</b> - {p.module_name} <button onClick={()=>editPaper(p)}>Edit</button> <button onClick={()=>removePaper(p.id)}>Remove</button></div>)}</td><td style={{padding:'8px',border:'1px solid #ddd'}}><button onClick={()=>setPreviewStudent(s)} style={{background:'#091342',color:'#fff',border:0,padding:'4px 8px',borderRadius:'4px',fontWeight:'bold',cursor:'pointer'}}>View Permit</button> <button onClick={()=>editStudent(s)}>Edit Student</button> <button onClick={async()=>{const amt=prompt('Enter Tuition Payment Amount (UGX) for '+s.full_name+':');if(!amt||isNaN(Number(amt)))return;await post('/api/admin/students/'+encodeURIComponent(s.reg_no)+'/payment',{amount:Number(amt)});}} style={{background:'#15803d',color:'#fff',border:0,padding:'4px 8px',borderRadius:'4px',cursor:'pointer'}}>+ Pay Fees</button> <button onClick={()=>addPaper(s.reg_no)}>Add Paper</button> <button onClick={()=>action(s.reg_no,'OVERRIDE')}>Override</button> <button onClick={()=>action(s.reg_no,'SUSPEND')}>Suspend</button></td></tr>)}
          </tbody></table>
        </div>
      </div>}

      {previewStudent && <div onClick={()=>setPreviewStudent(null)} style={{position:'fixed',inset:0,background:'rgba(9,19,66,0.75)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:9999,padding:'16px'}}><div onClick={e=>e.stopPropagation()} style={{background:'#fff',border:'3px double #091342',borderRadius:'8px',padding:'22px',maxWidth:'700px',width:'100%',maxHeight:'90vh',overflowY:'auto'}}><div style={{display:'flex',justifyContent:'space-between',alignItems:'center',borderBottom:'2px solid #b59a3a',paddingBottom:'10px',marginBottom:'14px'}}><div><h3 style={{margin:0,color:'#091342'}}>SEETA UNIVERSITY — OFFICIAL EXAM PERMIT</h3><small style={{color:'#b59a3a',fontWeight:'bold'}}>{previewStudent.faculty_name}</small></div><div style={{display:'flex',gap:'8px'}}><button onClick={()=>window.print()} style={{background:'#091342',color:'#fff',border:0,padding:'6px 12px',borderRadius:'4px',cursor:'pointer'}}>Print</button><button onClick={()=>setPreviewStudent(null)} style={{background:'#e2e8f0',border:0,padding:'6px 12px',borderRadius:'4px',cursor:'pointer'}}>Close</button></div></div><div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:'14px',marginBottom:'14px'}}>{previewStudent.photo_url ? <img src={assetUrl(previewStudent.photo_url)} alt='Student' style={{width:'96px',height:'108px',objectFit:'cover',border:'2px solid #091342',borderRadius:'4px'}} /> : <div style={{width:'96px',height:'108px',border:'2px solid #091342',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'10px'}}>PASSPORT PHOTO</div>}<div style={{flex:1,fontSize:'13px',lineHeight:'1.65'}}><p style={{margin:0}}><b>Name:</b> {previewStudent.full_name}</p><p style={{margin:0}}><b>Reg No:</b> {previewStudent.reg_no}</p><p style={{margin:0}}><b>Programme:</b> {previewStudent.programme} ({previewStudent.course_duration||'3 Years'})</p><p style={{margin:0}}><b>Level:</b> {previewStudent.year_of_study||'Year 1'} • {previewStudent.trimester||'Trimester I'}</p><p style={{margin:0}}><b>Tuition Paid:</b> UGX {Number(previewStudent.amount_paid||0).toLocaleString()} / {Number(previewStudent.total_fees||0).toLocaleString()}</p><p style={{margin:0}}><b>Permit Status:</b> <span style={{color:previewStudent.permit_status===0?'#dc2626':'#15803d',fontWeight:'bold'}}>{previewStudent.permit_status===2?'SPECIAL OVERRIDE':previewStudent.permit_status===1?'ELIGIBLE - CLEARED':'NOT ELIGIBLE / SUSPENDED'}</span></p></div><div style={{textAlign:'center',flexShrink:0,width:'124px',padding:'6px',border:'1px solid #cbd5e1',borderRadius:'4px'}}><QRCodeCanvas value={previewStudent.reg_no} size={220} marginSize={2} level='M' style={{width:'106px',height:'106px',display:'block',margin:'0 auto'}} /><div style={{fontSize:'10px',fontWeight:'bold',marginTop:'4px'}}>{previewStudent.reg_no}</div></div></div><table style={{width:'100%',borderCollapse:'collapse',fontSize:'12.5px'}}><thead><tr style={{background:'#f8f5e6'}}><th style={{padding:'6px',border:'1px solid #ccc'}}>Paper</th><th style={{padding:'6px',border:'1px solid #ccc'}}>Date & Time</th><th style={{padding:'6px',border:'1px solid #ccc'}}>Venue</th><th style={{padding:'6px',border:'1px solid #ccc'}}>Type</th><th style={{padding:'6px',border:'1px solid #ccc'}}>Invigilator</th></tr></thead><tbody>{registry.papers.filter(p=>p.reg_no===previewStudent.reg_no).map(p=><tr key={p.id}><td style={{padding:'6px',border:'1px solid #ccc'}}><b>{p.module_code}</b> - {p.module_name}</td><td style={{padding:'6px',border:'1px solid #ccc'}}>{String(p.exam_date||'').split('T')[0]} @ {p.exam_time}</td><td style={{padding:'6px',border:'1px solid #ccc'}}>{p.venue}</td><td style={{padding:'6px',border:'1px solid #ccc'}}>{p.paper_type||'NORMAL'}</td><td style={{padding:'6px',border:'1px solid #ccc'}}>{p.invigilator_name}</td></tr>)}</tbody></table></div></div>}
      {paperModal && <div onClick={()=>setPaperModal(null)} style={{position:'fixed',inset:0,background:'rgba(9,19,66,0.75)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:9999,padding:'16px'}}><form onSubmit={async e=>{e.preventDefault();try{const d=paperModal.mode==='EDIT'?await apiRequest('/api/admin/permits/papers/'+paperModal.id,{token,method:'PUT',body:JSON.stringify(paperModal)}):await apiRequest('/api/admin/permits/'+encodeURIComponent(paperModal.regNo)+'/papers',{token,method:'POST',body:JSON.stringify(paperModal)});setMsg(d.message);setPaperModal(null);await load();}catch(err){setMsg(err.message);}}} onClickCapture={e=>e.stopPropagation()} style={{background:'#fff',padding:'20px',borderRadius:'8px',maxWidth:'520px',width:'100%',display:'grid',gridTemplateColumns:'1fr 1fr',gap:'10px'}}><h3 style={{gridColumn:'1/-1',margin:0,color:'#091342'}}>{paperModal.mode==='EDIT'?'Edit Examination Paper':'Assign Examination Paper'} ({paperModal.regNo})</h3><select style={{gridColumn:'1/-1'}} value='' onChange={e=>{const m=registry.modules.find(x=>String(x.module_id)===e.target.value);if(m)setPaperModal({...paperModal,faculty_name:m.faculty_name||paperModal.faculty_name,course_name:m.course_name||paperModal.course_name,module_code:m.module_code,module_name:m.module_name,lecturer_name:m.lecturer_name||paperModal.lecturer_name,invigilator_name:m.invigilator_name||paperModal.invigilator_name,exam_date:m.exam_date?String(m.exam_date).slice(0,10):paperModal.exam_date,exam_time:m.exam_time||paperModal.exam_time,venue:m.venue||paperModal.venue});}}><option value=''>-- Quick-Fill from Saved Module / Examination --</option>{registry.modules.map(m=><option key={m.module_id} value={m.module_id}>{m.module_code} - {m.module_name} ({m.lecturer_name || 'No Lecturer'})</option>)}</select><select value={paperModal.faculty_name} onChange={e=>setPaperModal({...paperModal,faculty_name:e.target.value})} required><option value=''>Select Faculty</option>{allFaculties.map(f=><option key={f.faculty_name} value={f.faculty_name}>{f.faculty_name}</option>)}</select><select value={paperModal.course_name} onChange={e=>setPaperModal({...paperModal,course_name:e.target.value})}><option value=''>Select Course / Programme</option>{allCourses.map(c=><option key={c} value={c}>{c}</option>)}</select><input placeholder='Module Code' value={paperModal.module_code} onChange={e=>setPaperModal({...paperModal,module_code:e.target.value})} required /><input placeholder='Module Name' value={paperModal.module_name} onChange={e=>setPaperModal({...paperModal,module_name:e.target.value})} required /><select value={paperModal.lecturer_name} onChange={e=>{if(e.target.value==='__NEW_LEC__'){const n=prompt('Enter New Lecturer Full Name:');if(n){post('/api/admin/lecturers',{lecturer_name:n,faculty_name:paperModal.faculty_name||'General',email:'',courses_assigned:paperModal.course_name||''});setPaperModal({...paperModal,lecturer_name:n});}}else setPaperModal({...paperModal,lecturer_name:e.target.value});}}><option value=''>Select Saved Lecturer</option>{allLecturers.map(l=><option key={l.lecturer_id||l.lecturer_name} value={l.lecturer_name}>{l.lecturer_name}{l.courses_assigned?' ('+l.courses_assigned+')':''}</option>)}<option value='__NEW_LEC__'>+ Add New Lecturer...</option></select><select value={paperModal.invigilator_name} onChange={e=>{if(e.target.value==='__NEW_INV__'){const n=prompt('Enter New Invigilator Full Name:');if(n){post('/api/admin/staff',{full_name:n,role:'INVIGILATOR'});setPaperModal({...paperModal,invigilator_name:n});}}else setPaperModal({...paperModal,invigilator_name:e.target.value});}}><option value=''>Select Saved Invigilator</option>{allInvigilators.map(i=><option key={i.username||i.full_name} value={i.full_name}>{i.full_name}</option>)}<option value='__NEW_INV__'>+ Add New Invigilator...</option></select><input type='date' value={paperModal.exam_date} onChange={e=>setPaperModal({...paperModal,exam_date:e.target.value})} required /><input placeholder='Exam Time' value={paperModal.exam_time} onChange={e=>setPaperModal({...paperModal,exam_time:e.target.value})} required /><input placeholder='Exam Venue' value={paperModal.venue} onChange={e=>setPaperModal({...paperModal,venue:e.target.value})} required /><select value={paperModal.paper_type} onChange={e=>setPaperModal({...paperModal,paper_type:e.target.value})}><option value='NORMAL'>NORMAL</option><option value='RETAKE'>RETAKE</option></select><div style={{gridColumn:'1/-1',display:'flex',gap:'8px',justifyContent:'flex-end'}}><button type='button' onClick={()=>setPaperModal(null)}>Cancel</button><button type='submit' style={{background:'#091342',color:'#fff',border:0,padding:'8px 14px',borderRadius:'4px'}}>Save Paper</button></div></form></div>}
      {studentModal && <div onClick={()=>setStudentModal(null)} style={{position:'fixed',inset:0,background:'rgba(9,19,66,0.75)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:9999,padding:'16px'}}><form onSubmit={async e=>{e.preventDefault();try{const r=await apiRequest('/api/admin/students/'+encodeURIComponent(studentModal.reg_no),{token,method:'PUT',body:JSON.stringify(studentModal)});setMsg(r.message);setStudentModal(null);await load();}catch(err){setMsg(err.message);}}} onClickCapture={e=>e.stopPropagation()} style={{background:'#fff',padding:'20px',borderRadius:'8px',maxWidth:'520px',width:'100%',display:'grid',gridTemplateColumns:'1fr 1fr',gap:'10px'}}><h3 style={{gridColumn:'1/-1',margin:0,color:'#091342'}}>Edit Student ({studentModal.reg_no})</h3><input placeholder='Full Name' value={studentModal.full_name} onChange={e=>setStudentModal({...studentModal,full_name:e.target.value})} required /><input placeholder='Email' value={studentModal.email||''} onChange={e=>setStudentModal({...studentModal,email:e.target.value})} /><select value={studentModal.faculty_name||''} onChange={e=>setStudentModal({...studentModal,faculty_name:e.target.value})} required><option value=''>Select Faculty</option>{allFaculties.map(f=><option key={f.faculty_name} value={f.faculty_name}>{f.faculty_name}</option>)}</select><select value={studentModal.programme||''} onChange={e=>setStudentModal({...studentModal,programme:e.target.value})}><option value=''>Select Course / Programme</option>{allCourses.map(c=><option key={c} value={c}>{c}</option>)}</select><select value={studentModal.trimester} onChange={e=>setStudentModal({...studentModal,trimester:e.target.value})}><option>Trimester I</option><option>Trimester II</option><option>Trimester III</option></select><select value={studentModal.year_of_study} onChange={e=>setStudentModal({...studentModal,year_of_study:e.target.value})}><option>Year 1</option><option>Year 2</option><option>Year 3</option><option>Year 4</option><option>Year 5</option></select><select value={studentModal.course_duration} onChange={e=>setStudentModal({...studentModal,course_duration:e.target.value})}><option>2 Years</option><option>3 Years</option><option>4 Years</option><option>5 Years</option></select><input placeholder='Year Joined' value={studentModal.year_joined||''} onChange={e=>setStudentModal({...studentModal,year_joined:e.target.value})} /><input type='number' placeholder='Total Fees' value={studentModal.total_fees||0} onChange={e=>setStudentModal({...studentModal,total_fees:e.target.value})} /><input type='number' placeholder='Amount Paid' value={studentModal.amount_paid||0} onChange={e=>setStudentModal({...studentModal,amount_paid:e.target.value})} /><div style={{gridColumn:'1/-1',display:'flex',gap:'8px',justifyContent:'flex-end'}}><button type='button' onClick={()=>setStudentModal(null)}>Cancel</button><button type='submit' style={{background:'#091342',color:'#fff',border:0,padding:'8px 14px',borderRadius:'4px'}}>Save Student</button></div></form></div>}
      {tab === 'registry' && <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(280px,1fr))', gap:'16px' }}>
        <form onSubmit={e=>{e.preventDefault();post('/api/admin/staff',staff)}} style={{background:'#fff',padding:'16px',borderRadius:'8px',display:'flex',flexDirection:'column',gap:'8px'}}>
          <h3>Create Staff Account</h3>
          <input placeholder="Login username" value={staff.username} onChange={e=>setStaff({...staff,username:e.target.value})} required />
          <input placeholder="Full name" value={staff.full_name} onChange={e=>setStaff({...staff,full_name:e.target.value})} required />
          <input type="password" placeholder="Initial password (8+ characters)" minLength={8} value={staff.password} onChange={e=>setStaff({...staff,password:e.target.value})} required />
          <input placeholder="Recovery PIN" value={staff.security_pin} onChange={e=>setStaff({...staff,security_pin:e.target.value})} required />
          <select value={staff.role} onChange={e=>setStaff({...staff,role:e.target.value})}><option value="INVIGILATOR">Invigilator</option><option value="ADMIN">Admin</option></select>
          <button>Create account</button>
        </form>
        <form onSubmit={e=>{e.preventDefault();post('/api/admin/faculties',faculty)}} style={{background:'#fff',padding:'16px',borderRadius:'8px',display:'flex',flexDirection:'column',gap:'8px'}}><h3>Register / Update Faculty</h3><select value={faculty.faculty_name} onChange={e=>{const found=allFaculties.find(x=>x.faculty_name===e.target.value);setFaculty({faculty_name:e.target.value,dean_name:found?.dean_name||''});}}><option value=''>-- Select Existing Faculty (or type new below) --</option>{allFaculties.map(f=><option key={f.faculty_id || f.faculty_name} value={f.faculty_name}>{f.faculty_name}</option>)}</select><input placeholder="Or type new / edit Faculty name" value={faculty.faculty_name} onChange={e=>setFaculty({...faculty,faculty_name:e.target.value})} required/><input placeholder="Dean name" value={faculty.dean_name} onChange={e=>setFaculty({...faculty,dean_name:e.target.value})}/><button>Save Faculty</button></form>
        <form onSubmit={e=>{e.preventDefault();post('/api/admin/staff',{...invigForm,role:'INVIGILATOR'});setInvigForm({full_name:'',username:'',password:'',security_pin:'8888'});}} style={{background:'#fff',padding:'16px',borderRadius:'8px',display:'flex',flexDirection:'column',gap:'8px'}}><h3>Register Invigilator</h3><input placeholder='Invigilator Full Name' value={invigForm.full_name} onChange={e=>setInvigForm({...invigForm,full_name:e.target.value})} required/><input placeholder='Login Username (optional)' value={invigForm.username} onChange={e=>setInvigForm({...invigForm,username:e.target.value})}/><input placeholder='Password (default: invigilator@SU)' value={invigForm.password} onChange={e=>setInvigForm({...invigForm,password:e.target.value})}/><button>Save Invigilator</button></form><form onSubmit={e=>{e.preventDefault();post('/api/admin/lecturers',lecturer)}} style={{background:'#fff',padding:'16px',borderRadius:'8px',display:'flex',flexDirection:'column',gap:'8px'}}><h3>Register Lecturer</h3><input placeholder="Lecturer name" value={lecturer.lecturer_name} onChange={e=>setLecturer({...lecturer,lecturer_name:e.target.value})} required/><select value={lecturer.faculty_name} onChange={e=>setLecturer({...lecturer,faculty_name:e.target.value})} required><option value="">Select Faculty</option>{allFaculties.map(f=><option key={f.faculty_id || f.faculty_name} value={f.faculty_name}>{f.faculty_name}</option>)}</select><select value={lecturer.courses_assigned} onChange={e=>{if(e.target.value==='__NEW__'){const c=prompt('Enter new Course / Programme:');if(c){setCustomCourses(prev=>[...new Set([...prev,c])]);setLecturer({...lecturer,courses_assigned:c});}}else setLecturer({...lecturer,courses_assigned:e.target.value});}}><option value=''>Assign Course / Programme</option>{allCourses.map(c=><option key={c} value={c}>{c}</option>)}<option value='__NEW__'>+ Add New Course / Programme...</option></select><input placeholder="Email" value={lecturer.email} onChange={e=>setLecturer({...lecturer,email:e.target.value})}/><button>Save Lecturer</button></form>
        <form onSubmit={e=>{e.preventDefault();post('/api/admin/modules',module)}} style={{background:'#fff',padding:'16px',borderRadius:'8px',display:'grid',gridTemplateColumns:'1fr 1fr',gap:'8px'}}><h3 style={{gridColumn:'1/-1',margin:0}}>Register Module / Examination</h3><select value={module.faculty_name} onChange={e=>setModule({...module,faculty_name:e.target.value})} required><option value="">Faculty</option>{allFaculties.map(f=><option key={f.faculty_id || f.faculty_name} value={f.faculty_name}>{f.faculty_name}</option>)}</select><select value={module.course_name} onChange={e => { if (e.target.value === '__NEW__') { const c = prompt('Enter new Course / Programme name:'); if (c) { setCustomCourses(prev=>[...new Set([...prev,c])]); setModule({...module, course_name:c}); } } else setModule({...module, course_name:e.target.value}); }}><option value=''>Select Course / Programme</option>{allCourses.map(c=><option key={c} value={c}>{c}</option>)}<option value='__NEW__'>+ Add New Course / Programme...</option></select><input placeholder="Module code" value={module.module_code} onChange={e=>setModule({...module,module_code:e.target.value})} required/><input placeholder="Module name" value={module.module_name} onChange={e=>setModule({...module,module_name:e.target.value})} required/><select value={module.lecturer_name} onChange={e=>{if(e.target.value==='__NEW_LEC__'){const n=prompt('Enter New Lecturer Full Name:');if(n){post('/api/admin/lecturers',{lecturer_name:n,faculty_name:module.faculty_name||'General',email:'',courses_assigned:module.course_name||''});setModule({...module,lecturer_name:n});}}else setModule({...module,lecturer_name:e.target.value});}}><option value=''>Select Lecturer</option>{allLecturers.map(l=><option key={l.lecturer_id||l.lecturer_name} value={l.lecturer_name}>{l.lecturer_name}{l.courses_assigned ? ' ('+l.courses_assigned+')' : ''}</option>)}<option value='__NEW_LEC__'>+ Add New Lecturer...</option></select><select value={module.invigilator_name} onChange={e=>{if(e.target.value==='__NEW_INV__'){const n=prompt('Enter Invigilator Full Name:');if(n){post('/api/admin/staff',{full_name:n,role:'INVIGILATOR'});setModule({...module,invigilator_name:n});}}else setModule({...module,invigilator_name:e.target.value});}}><option value=''>Select Invigilator</option>{allInvigilators.map(i=><option key={i.username||i.full_name} value={i.full_name}>{i.full_name}</option>)}<option value='__NEW_INV__'>+ Add New Invigilator...</option></select><input type="date" value={module.exam_date} onChange={e=>setModule({...module,exam_date:e.target.value})} required/><input placeholder="Exam time" value={module.exam_time} onChange={e=>setModule({...module,exam_time:e.target.value})} required/><input placeholder="Exam venue" value={module.venue} onChange={e=>setModule({...module,venue:e.target.value})} required/><button style={{gridColumn:'1/-1'}}>Save Module</button></form><div style={{gridColumn:'1/-1',background:'#fff',padding:'16px',borderRadius:'8px'}}><h3>Manage & Edit Saved Faculties, Courses, Lecturers & Modules</h3><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(240px,1fr))',gap:'12px',fontSize:'13px'}}><div><b>Faculties ({allFaculties.length})</b>{allFaculties.map(f=><div key={f.faculty_name} style={{display:'flex',justifyContent:'space-between',padding:'4px 0',borderBottom:'1px solid #eee'}}><span>{f.faculty_name}</span><button type='button' onClick={async()=>{const n=prompt('Edit Faculty Name',f.faculty_name);if(!n)return;const d=prompt('Edit Dean Name',f.dean_name||'');if(String(f.faculty_id).startsWith('def-')){await post('/api/admin/faculties',{faculty_name:n,dean_name:d});}else{await apiRequest('/api/admin/faculties/'+f.faculty_id,{token,method:'PUT',body:JSON.stringify({faculty_name:n,dean_name:d})});load();}}}>Edit</button></div>)}</div><div><b>Courses / Programmes ({allCourses.length})</b>{allCourses.map(c=><div key={c} style={{display:'flex',justifyContent:'space-between',padding:'4px 0',borderBottom:'1px solid #eee'}}><span>{c}</span><button type='button' onClick={()=>{const n=prompt('Edit Course Name',c);if(n)setCustomCourses(prev=>prev.map(x=>x===c?n:x));}}>Edit</button></div>)}</div><div><b>Invigilators ({allInvigilators.length})</b>{allInvigilators.map(i=><div key={i.username||i.full_name} style={{display:'flex',justifyContent:'space-between',padding:'4px 0',borderBottom:'1px solid #eee'}}><span>{i.full_name}</span><button type='button' onClick={async()=>{const n=prompt('Edit Invigilator Name',i.full_name);if(!n)return;await apiRequest('/api/admin/invigilators/'+encodeURIComponent(i.username),{token,method:'PUT',body:JSON.stringify({full_name:n})});load();}}>Edit</button></div>)}</div><div><b>Lecturers ({registry.lecturers.length})</b>{registry.lecturers.map(l=><div key={l.lecturer_id} style={{display:'flex',justifyContent:'space-between',padding:'4px 0',borderBottom:'1px solid #eee'}}><span>{l.lecturer_name} ({l.faculty_name}{l.courses_assigned ? ' • ' + l.courses_assigned : ''})</span><button type='button' onClick={async()=>{const n=prompt('Edit Lecturer Name',l.lecturer_name);if(!n)return;const fac=prompt('Edit Faculty',l.faculty_name);const crs=prompt('Edit Assigned Course / Programme',l.courses_assigned||'');await apiRequest('/api/admin/lecturers/'+l.lecturer_id,{token,method:'PUT',body:JSON.stringify({lecturer_name:n,faculty_name:fac||l.faculty_name,email:l.email,courses_assigned:crs||l.courses_assigned||''})});load();}}>Edit</button></div>)}</div><div><b>Modules ({registry.modules.length})</b>{registry.modules.map(m=><div key={m.module_id} style={{display:'flex',justifyContent:'space-between',padding:'4px 0',borderBottom:'1px solid #eee'}}><span><b>{m.module_code}</b> - {m.module_name}</span><button type='button' onClick={async()=>{const mc=prompt('Module Code',m.module_code);if(!mc)return;const mn=prompt('Module Name',m.module_name);const lec=prompt('Lecturer',m.lecturer_name);const inv=prompt('Invigilator',m.invigilator_name);const ven=prompt('Venue',m.venue);await apiRequest('/api/admin/modules/'+m.module_id,{token,method:'PUT',body:JSON.stringify({...m,module_code:mc,module_name:mn||m.module_name,lecturer_name:lec||m.lecturer_name,invigilator_name:inv||m.invigilator_name,venue:ven||m.venue})});load();}}>Edit</button></div>)}</div></div></div>
      </div>}

      {tab === 'reports' && <div style={{background:'#fff',padding:'18px',borderRadius:'8px'}}><h3>Received Examination & Attendance Reports</h3><table style={{width:'100%',borderCollapse:'collapse',fontSize:'13px'}}><thead><tr>{['Invigilator','Module','Venue','Present','Absent','Actions'].map(h=><th key={h} style={{padding:'8px',border:'1px solid #ddd'}}>{h}</th>)}</tr></thead><tbody>{registry.reports.map(r=><tr key={r.report_id}><td style={{padding:'8px',border:'1px solid #ddd'}}>{r.invigilator_name}</td><td style={{padding:'8px',border:'1px solid #ddd'}}>{r.module_code} - {r.module_name}</td><td style={{padding:'8px',border:'1px solid #ddd'}}>{r.venue}</td><td style={{padding:'8px',border:'1px solid #ddd'}}>{r.present_count}</td><td style={{padding:'8px',border:'1px solid #ddd'}}>{r.absent_count}</td><td style={{padding:'8px',border:'1px solid #ddd'}}><button onClick={()=>printReport(r)}>View / Print Report</button></td></tr>)}</tbody></table></div>}

      {tab === 'audit' && <div style={{background:'#fff',padding:'18px',borderRadius:'8px'}}><h3>Live Scan Audit Log</h3>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <label style={{ fontWeight: 'bold' }}>Total Students:</label>
            <div style={{ padding: '10px', borderRadius: '5px', background: '#f0f9ff', border: '1px solid #bee3f8' }}>{totalStudents}</div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <label style={{ fontWeight: 'bold' }}>Cleared Students:</label>
            <div style={{ padding: '10px', borderRadius: '5px', background: '#f0f9ff', border: '1px solid #bee3f8' }}>{clearedStudents}</div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <label style={{ fontWeight: 'bold' }}>Blocked Students:</label>
            <div style={{ padding: '10px', borderRadius: '5px', background: '#f0f9ff', border: '1px solid #bee3f8' }}>{blockedStudents}</div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <label style={{ fontWeight: 'bold' }}>Verified Today:</label>
            <div style={{ padding: '10px', borderRadius: '5px', background: '#f0f9ff', border: '1px solid #bee3f8' }}>{verifiedToday}</div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '16px', marginBottom: '16px' }}>
          <input type="text" placeholder="Search students..." value={studentSearch} onChange={e => setStudentSearch(e.target.value)} style={{ flex: 1, padding: '10px', borderRadius: '5px', border: '1px solid #ddd' }} />
          <input type="text" placeholder="Search modules..." value={moduleSearch} onChange={e => setModuleSearch(e.target.value)} style={{ flex: 1, padding: '10px', borderRadius: '5px', border: '1px solid #ddd' }} />
          <select value={facultyFilter} onChange={e => setFacultyFilter(e.target.value)} style={{ padding: '10px', borderRadius: '5px', border: '1px solid #ddd' }}>
            <option value="">All Faculties</option>
            {registry.faculties.map(faculty => <option key={faculty.faculty_id} value={faculty.faculty_name}>{faculty.faculty_name}</option>)}
          </select>
        </div>

        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', marginTop: '16px' }}>
          <thead>
            <tr style={{ background: '#f8f5e6' }}>
              {['Timestamp', 'Registration Number', 'Venue', 'Result', 'QR Token'].map(header => <th key={header} style={{ padding: '8px', border: '1px solid #ddd' }}>{header}</th>)}
            </tr>
          </thead>
          <tbody>
            {liveAudit.filter(log => (!facultyFilter || log.faculty_name === facultyFilter) && (!studentSearch || log.reg_no.includes(studentSearch)) && (!moduleSearch || log.module_code.includes(moduleSearch))).map(log => (
              <tr key={log.id}>
                <td style={{ padding: '8px', border: '1px solid #ddd' }}>{new Date(log.scan_time).toLocaleString()}</td>
                <td style={{ padding: '8px', border: '1px solid #ddd' }}>{log.reg_no}</td>
                <td style={{ padding: '8px', border: '1px solid #ddd' }}>{log.venue}</td>
                <td style={{ padding: '8px', border: '1px solid #ddd' }}>{log.result}</td>
                <td style={{ padding: '8px', border: '1px solid #ddd' }}>{log.qr_token}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>}
    </div>
  );
}












