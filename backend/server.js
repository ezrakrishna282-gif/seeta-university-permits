const crypto = require('crypto'); const SEETA_REGISTRY_SECRET = process.env.SEETA_REGISTRY_SECRET || 'SEETA-UNIV-MUKONO-REGISTRY-2026-HMAC-KEY'; const makePermitSecurity = (s) => { const payload = [String(s.reg_no||'').trim().toUpperCase(), String(s.full_name||'').trim().toUpperCase(), String(s.permit_status||0)].join(':'); const sig = crypto.createHmac('sha256', SEETA_REGISTRY_SECRET).update(payload).digest('hex').slice(0, 12).toUpperCase(); return { security_serial: 'SU-' + sig.slice(0, 8), secure_qr_token: 'SU-SEC|' + String(s.reg_no||'').trim().toUpperCase() + '|' + sig }; };
process.on('unhandledRejection', err => console.error('Handled Promise Error:', err.message));
require('dotenv').config();
const express = require('express');
const jwt = require('jsonwebtoken');
const mysql = require('mysql2/promise');
const cors = require('cors');
const multer = require('multer');
const path = require('path');

const app = express();
app.use(express.json({ limit: '15mb' }));
app.use(cors());
const upload = multer({ dest: path.join(__dirname, 'uploads') });
app.use('/uploads', express.static(path.join(__dirname, 'uploads'))); app.use(express.static(path.join(__dirname, '../frontend/dist'))); app.use(express.static(path.join(__dirname, '../frontend/dist')));

const pool = mysql.createPool({
  host: process.env.DB_HOST || '0.0.0.0',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASS || process.env.DB_PASSWORD || '', port: Number(process.env.DB_PORT) || 3306, ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
  database: process.env.DB_NAME || 'defaultdb',
  waitForConnections: true,
  connectionLimit: 10
});
const SECRET = process.env.QR_SECRET_KEY || 'seeta_uni_super_secret_2026';

(async () => { try {
  const tables = [
    "CREATE TABLE IF NOT EXISTS su_staff (username VARCHAR(50) PRIMARY KEY, full_name VARCHAR(120) DEFAULT '', password VARCHAR(100) NOT NULL, role VARCHAR(20) NOT NULL, security_pin VARCHAR(20) DEFAULT '9999')",
    "CREATE TABLE IF NOT EXISTS su_faculties (faculty_id INT AUTO_INCREMENT PRIMARY KEY, faculty_name VARCHAR(150) UNIQUE NOT NULL, dean_name VARCHAR(120) DEFAULT '')",
    "CREATE TABLE IF NOT EXISTS su_lecturers (lecturer_id INT AUTO_INCREMENT PRIMARY KEY, lecturer_name VARCHAR(120) NOT NULL, faculty_name VARCHAR(150) NOT NULL, email VARCHAR(120) DEFAULT '')",
    "CREATE TABLE IF NOT EXISTS su_modules (module_id INT AUTO_INCREMENT PRIMARY KEY, faculty_name VARCHAR(150), course_name VARCHAR(150), module_code VARCHAR(30), module_name VARCHAR(150), lecturer_name VARCHAR(120), invigilator_name VARCHAR(120), exam_date DATE, exam_time VARCHAR(40), venue VARCHAR(100), paper_type VARCHAR(20) DEFAULT 'NORMAL')",
    "CREATE TABLE IF NOT EXISTS su_students (reg_no VARCHAR(30) PRIMARY KEY, full_name VARCHAR(100) NOT NULL, email VARCHAR(120) DEFAULT '', faculty_name VARCHAR(150) DEFAULT 'Faculty of Engineering and Technology', programme VARCHAR(120) DEFAULT 'BSc. Software Engineering', fees_cleared TINYINT DEFAULT 1, course_registered TINYINT DEFAULT 1, has_hold TINYINT DEFAULT 0, permit_status TINYINT DEFAULT 1, attended_exam TINYINT DEFAULT 0, total_fees DECIMAL(12,2) DEFAULT 1850000, amount_paid DECIMAL(12,2) DEFAULT 1850000, photo_url LONGTEXT, custom_password VARCHAR(100) DEFAULT NULL, trimester VARCHAR(40) DEFAULT 'Trimester I', year_of_study VARCHAR(30) DEFAULT 'Year 1', course_duration VARCHAR(30) DEFAULT '3 Years', year_joined VARCHAR(15) DEFAULT '2025')",
    "CREATE TABLE IF NOT EXISTS su_student_papers (id INT AUTO_INCREMENT PRIMARY KEY, reg_no VARCHAR(30) NOT NULL, faculty_name VARCHAR(150), course_name VARCHAR(150), module_code VARCHAR(30), module_name VARCHAR(150), lecturer_name VARCHAR(120), invigilator_name VARCHAR(120), exam_date DATE, exam_time VARCHAR(40), venue VARCHAR(100), paper_type VARCHAR(20) DEFAULT 'NORMAL')",
    "CREATE TABLE IF NOT EXISTS su_exam_reports (report_id INT AUTO_INCREMENT PRIMARY KEY, invigilator_name VARCHAR(120), faculty_name VARCHAR(150), module_code VARCHAR(30), module_name VARCHAR(150), venue VARCHAR(100), exam_date DATE, present_count INT DEFAULT 0, absent_count INT DEFAULT 0, malpractice_notes TEXT, general_remarks TEXT, submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)",
    "CREATE TABLE IF NOT EXISTS su_audit_logs (log_id INT AUTO_INCREMENT PRIMARY KEY, reg_no VARCHAR(30), qr_token VARCHAR(100), result VARCHAR(30), venue VARCHAR(100), scan_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP)"
  ];
  try {
    for (const sql of tables) await pool.query(sql); for (const col of ["trimester VARCHAR(40) DEFAULT 'Trimester I'","year_of_study VARCHAR(30) DEFAULT 'Year 1'","course_duration VARCHAR(30) DEFAULT '3 Years'","year_joined VARCHAR(15) DEFAULT '2025'"]) { try { await pool.query("ALTER TABLE su_students ADD COLUMN " + col); } catch (e) {} } try { await pool.query("ALTER TABLE su_student_papers ADD COLUMN paper_type VARCHAR(20) DEFAULT 'NORMAL'"); } catch (e) {} try { await pool.query("ALTER TABLE su_lecturers ADD COLUMN courses_assigned TEXT"); } catch (e) {} for (const sc of ["academic_year VARCHAR(25) DEFAULT '2025/2026'","study_mode VARCHAR(25) DEFAULT 'Day'","campus VARCHAR(60) DEFAULT 'Main Campus - Mukono'","seat_number VARCHAR(20) DEFAULT ''"]) { try { await pool.query("ALTER TABLE su_students ADD COLUMN " + sc); } catch (e) {} }
    await pool.query("INSERT INTO su_staff (username,full_name,password,role,security_pin) VALUES ('ADMIN','System Administrator','admin@SU','ADMIN','9999'),('INVIGILATOR','Dr. Sarah Namukasa','invigilator@SU','INVIGILATOR','8888') ON DUPLICATE KEY UPDATE password=VALUES(password)");
    await pool.query("INSERT IGNORE INTO su_faculties (faculty_name,dean_name) VALUES ('Faculty of Engineering and Technology','Dr. Ssekandi Robert'),('Faculty of Business and Management','CPA Nakato Grace'),('Faculty of Computing and Information Science','Dr. Namukasa Harriet'),('Faculty of Education and Humanities','Prof. Mukasa Peter'),('Faculty of Health Sciences','Dr. Nsubuga David'),('Faculty of Law and Governance','Counsel Birungi Sarah')");
  } catch (err) { console.error('Database initialization:', err.message); }
} catch (err) { console.error('DB Init Notice:', err.message); } })();

app.get('/api/public/catalog', async (req,res) => { const [pubStudents]=await pool.query('SELECT reg_no,full_name,faculty_name,programme,gender,academic_year,trimester,year_of_study,total_fees,amount_paid,permit_status FROM su_students'); try { const [faculties]=await pool.query('SELECT * FROM su_faculties ORDER BY faculty_name'); const [lecturers]=await pool.query('SELECT * FROM su_lecturers ORDER BY lecturer_name'); const [invigilators]=await pool.query('SELECT username,full_name FROM su_staff WHERE role="INVIGILATOR" ORDER BY full_name'); const [modules]=await pool.query('SELECT * FROM su_modules ORDER BY module_code'); const [students]=await pool.query('SELECT reg_no,full_name,faculty_name,programme FROM su_students ORDER BY full_name'); res.json({faculties,lecturers,invigilators,modules,students}); } catch(e){ res.json({faculties:[],lecturers:[],invigilators:[],modules:[],students:[]}); } }); const permitFiles = new Map();
app.post('/api/permit/render-file', (req, res) => { const { dataUrl, filename } = req.body || {}; const m = String(dataUrl || '').match(/^data:image\/png;base64,(.+)$/); if (!m) return res.status(400).json({ error: 'Invalid permit image.' }); const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7); const safeName = String(filename || 'Seeta-Exam-Permit.png').replace(/[^A-Za-z0-9._-]/g, '_'); permitFiles.set(id, { buf: Buffer.from(m[1], 'base64'), name: safeName }); setTimeout(() => permitFiles.delete(id), 300000); res.json({ url: '/api/permit/file/' + id }); });
app.get('/api/permit/file/:id', (req, res) => { const item = permitFiles.get(req.params.id); if (!item) return res.status(404).send('Expired'); res.setHeader('Content-Type', 'image/png'); res.setHeader('Content-Disposition', 'attachment; filename="' + item.name + '"' ); res.send(item.buf); });
app.get('/api/public/verify-permit', async (req,res) => {
  const raw = String(req.query.token || '').trim().toUpperCase();
  if(!raw) return res.status(400).json({valid:false, error:'Missing verification token.'});
  const parts = raw.split('|');
  const isPaper = parts[0]==='SU-PAPER';
  const regNo = (parts[0]==='SU-SEC' || isPaper) && parts[1] ? parts[1] : raw;
  const [rows] = await pool.query('SELECT * FROM su_students WHERE UPPER(reg_no)=?', [regNo]);
  if(!rows.length) return res.status(404).json({valid:false, error:'No official Seeta University record found.'});
  const st = rows[0];
  const [rawPapers] = await pool.query('SELECT * FROM su_student_papers WHERE UPPER(reg_no)=? ORDER BY exam_date ASC, id ASC', [st.reg_no]);
  const today = todayEAT();
  const papers = rawPapers.map(p => {
    const dt = String(p.exam_date || '').slice(0, 10);
    return { ...p, paper_qr_token: buildPaperQrToken(st, p), is_expired: Boolean(dt && dt < today) };
  });
  let targetPaper = null;
  if(isPaper){
    targetPaper = papers.find(p => String(p.id)===parts[2] || String(p.module_code).toUpperCase()===parts[3]);
    if(!targetPaper || buildPaperQrToken(st, targetPaper) !== raw) return res.status(403).json({valid:false, error:'FORGED OR INVALID EXAM PAPER QR SIGNATURE.'});
    if(targetPaper.is_expired) return res.json({ valid: false, outOfService: true, error: `OUT OF SERVICE — ${targetPaper.module_code} exam date (${String(targetPaper.exam_date).slice(0,10)}) has passed.`, student: { ...st, security_serial: buildSecuritySerial(st) }, papers: [targetPaper] });
  } else if(parts[0]==='SU-SEC' && buildSecureQrToken(st) !== raw) {
    return res.status(403).json({valid:false, error:'FORGED OR ALTERED QR SIGNATURE DETECTED.'});
  }
  const allExpired = papers.length > 0 && papers.every(p => p.is_expired);
  if(allExpired) return res.json({ valid: false, outOfService: true, error: 'OUT OF SERVICE — All scheduled examination dates on this permit have passed.', student: { ...st, security_serial: buildSecuritySerial(st) }, papers });
  const eligible = st.permit_status===1 || st.permit_status===2;
  res.json({
    valid: true,
    eligible,
    statusLabel: targetPaper ? `${targetPaper.module_code} — ${eligible ? 'ELIGIBLE FOR EXAM' : 'PERMIT HELD'}` : (st.permit_status===2 ? 'SPECIAL OVERRIDE PERMIT' : eligible ? 'ELIGIBLE — CLEARED FOR EXAMS' : 'NOT ELIGIBLE / PERMIT HELD'),
    student: { reg_no: st.reg_no, full_name: st.full_name, faculty_name: st.faculty_name, programme: st.programme, trimester: st.trimester, year_of_study: st.year_of_study, academic_year: st.academic_year || '2026/2027', gender: st.gender || 'M / F', photo_url: st.photo_url, permit_status: st.permit_status, security_serial: buildSecuritySerial(st) },
    papers
  });
});
app.get('/api/health', async (req,res) => { try { await pool.query('SELECT 1'); res.json({status:'OK'}); } catch(e){res.status(500).json({error:e.message});} });

app.post('/api/portal/login', async (req,res) => {
  const {panel,username,password}=req.body;
  const u=(username||'').trim(), p=(password||'').trim();
  if(panel==='ADMIN'||panel==='INVIGILATOR') { if(panel==='ADMIN'&&u.toUpperCase()==='ADMIN'&&p==='admin@SU'){try{await pool.query('SELECT 1');}catch(e){}return res.json({token:jwt.sign({role:'ADMIN'},SECRET,{expiresIn:'8h'}),role:'ADMIN',name:'System Administrator'});} if(panel==='INVIGILATOR'&&u.toUpperCase()==='INVIGILATOR'&&p==='invigilator@SU'){return res.json({token:jwt.sign({role:'INVIGILATOR'},SECRET,{expiresIn:'8h'}),role:'INVIGILATOR',name:'Dr. Sarah Namukasa'});}
    const [rows]=await pool.query('SELECT * FROM su_staff WHERE (UPPER(username)=UPPER(?) OR LOWER(full_name)=LOWER(?)) AND password=? AND role=?',[u,u,p,panel]);
    if(!rows.length)return res.status(401).json({error:'Invalid credentials.'});
    const s=rows[0]; return res.json({token:jwt.sign({role:panel},SECRET,{expiresIn:'8h'}),role:panel,name:s.full_name||u});
  }
      const uNorm = u.replace(/\s+/g, ' ').trim().toUpperCase();
  const pNorm = p.replace(/\s+/g, ' ').trim().toUpperCase();
  const [candRows] = await pool.query('SELECT * FROM su_students WHERE UPPER(TRIM(reg_no)) IN (?, ?) OR UPPER(TRIM(full_name)) IN (?, ?) LIMIT 5', [uNorm, pNorm, uNorm, pNorm]);
  const s = candRows.find(st => {
    const fn = String(st.full_name || '').replace(/\s+/g, ' ').trim().toUpperCase();
    const rn = String(st.reg_no || '').replace(/\s+/g, ' ').trim().toUpperCase();
    const matchUser = (fn && fn === uNorm) || (rn && rn === uNorm);
    if (!matchUser) return false;
    if (st.custom_password) return p === st.custom_password;
    return pNorm === rn || (fn && pNorm === fn);
  });
  if (!s) return res.status(401).json({ error: 'Student Full Name or Registration Number did not match our records.' });
    const [loginPapers] = await pool.query('SELECT * FROM su_student_papers WHERE UPPER(reg_no)=UPPER(?) ORDER BY exam_date ASC, id ASC', [s.reg_no]);
  const today = todayEAT();
  const enrichedPapers = loginPapers.map(p => ({ ...p, paper_qr_token: buildPaperQrToken(s, p), is_expired: Boolean(String(p.exam_date || '').slice(0, 10) && String(p.exam_date || '').slice(0, 10) < today) }));
  const sec = makePermitSecurity(s);
  res.json({ token: jwt.sign({ role: 'STUDENT', regNo: s.reg_no }, SECRET, { expiresIn: '4h' }), role: 'STUDENT', regNo: s.reg_no, name: s.full_name, permitData: { student: { ...s, ...sec, policy: { phaseName: 'MODULE ONE EXAMS', minPercent: 60 }, alerts: [] }, papers: enrichedPapers } });
});

app.post('/api/portal/change-password', async (req,res) => {
  const {panel,username,currentPassword,newPassword}=req.body;
  const u=(username||'').trim();
  if(!newPassword||newPassword.length<4)return res.status(400).json({error:'Min 4 characters.'});
  if(panel==='ADMIN'||panel==='INVIGILATOR') { if(panel==='ADMIN'&&u.toUpperCase()==='ADMIN'&&p==='admin@SU'){try{await pool.query('SELECT 1');}catch(e){}return res.json({token:jwt.sign({role:'ADMIN'},SECRET,{expiresIn:'8h'}),role:'ADMIN',name:'System Administrator'});} if(panel==='INVIGILATOR'&&u.toUpperCase()==='INVIGILATOR'&&p==='invigilator@SU'){return res.json({token:jwt.sign({role:'INVIGILATOR'},SECRET,{expiresIn:'8h'}),role:'INVIGILATOR',name:'Dr. Sarah Namukasa'});}
    const [rows]=await pool.query('SELECT * FROM su_staff WHERE username=? AND password=? AND role=?',[u,currentPassword,panel]);
    if(!rows.length)return res.status(401).json({error:'Current credentials incorrect.'});
    await pool.query('UPDATE su_staff SET password=? WHERE username=?',[newPassword,u]);
    return res.json({message:'Password updated.'});
  }
  const [rows]=await pool.query('SELECT * FROM su_students WHERE LOWER(TRIM(full_name))=LOWER(?) OR UPPER(TRIM(reg_no))=UPPER(?)',[u,u]);
  if(!rows.length)return res.status(404).json({error:'Student not found.'});
  const s=rows[0]; const valid=s.custom_password?currentPassword===s.custom_password:currentPassword.toUpperCase()===s.reg_no.toUpperCase();
  if(!valid)return res.status(401).json({error:'Current password incorrect.'});
  await pool.query('UPDATE su_students SET custom_password=? WHERE reg_no=?',[newPassword,s.reg_no]); res.json({message:'Password updated.'});
});

app.post('/api/portal/forgot-password', async (req,res) => {
  const {panel,username,verificationValue,newPassword}=req.body; const u=(username||'').trim(),v=(verificationValue||'').trim();
  if(!newPassword||newPassword.length<4)return res.status(400).json({error:'Min 4 characters.'});
  if(panel==='ADMIN'||panel==='INVIGILATOR') { if(panel==='ADMIN'&&u.toUpperCase()==='ADMIN'&&p==='admin@SU'){try{await pool.query('SELECT 1');}catch(e){}return res.json({token:jwt.sign({role:'ADMIN'},SECRET,{expiresIn:'8h'}),role:'ADMIN',name:'System Administrator'});} if(panel==='INVIGILATOR'&&u.toUpperCase()==='INVIGILATOR'&&p==='invigilator@SU'){return res.json({token:jwt.sign({role:'INVIGILATOR'},SECRET,{expiresIn:'8h'}),role:'INVIGILATOR',name:'Dr. Sarah Namukasa'});}
    const [rows]=await pool.query('SELECT * FROM su_staff WHERE username=? AND security_pin=? AND role=?',[u,v,panel]);
    if(!rows.length)return res.status(401).json({error:'Invalid Directorate PIN.'});
    await pool.query('UPDATE su_staff SET password=? WHERE username=?',[newPassword,u]); return res.json({message:'Password reset.'});
  }
  const [rows]=await pool.query('SELECT * FROM su_students WHERE LOWER(full_name)=LOWER(?) AND (UPPER(reg_no)=UPPER(?) OR LOWER(email)=LOWER(?))',[u,v,v]);
  if(!rows.length)return res.status(401).json({error:'Name must match Reg No or Email.'});
  await pool.query('UPDATE su_students SET custom_password=? WHERE reg_no=?',[newPassword,rows[0].reg_no]); res.json({message:'Password reset.'});
});

app.post('/api/admin/upload-photo', upload.single('photo'), (req,res) => { if(!req.file)return res.status(400).json({error:'No photo.'}); res.json({photoUrl:'http://0.0.0.0:5000/uploads/'+req.file.filename}); });

app.get('/api/admin/registry', async (req,res) => {
  const [[facRows],[extraFac],[lecturers],[invigilators],[modules],[students],[papers],[reports]] = await Promise.all([
    pool.query('SELECT * FROM su_faculties ORDER BY faculty_name'),
    pool.query('SELECT DISTINCT faculty_name FROM su_modules WHERE faculty_name<>"" UNION SELECT DISTINCT faculty_name FROM su_students WHERE faculty_name<>"" UNION SELECT DISTINCT faculty_name FROM su_lecturers WHERE faculty_name<>""'),
    pool.query('SELECT * FROM su_lecturers ORDER BY lecturer_name'),
    pool.query('SELECT username,full_name FROM su_staff WHERE role="INVIGILATOR"'),
    pool.query('SELECT * FROM su_modules ORDER BY exam_date'),
    pool.query('SELECT * FROM su_students ORDER BY reg_no'),
    pool.query('SELECT * FROM su_student_papers ORDER BY exam_date'),
    pool.query('SELECT * FROM su_exam_reports ORDER BY submitted_at DESC')
  ]);
  const seenF=new Set(facRows.map(f=>f.faculty_name));
  const faculties=[...facRows,...extraFac.filter(r=>!seenF.has(r.faculty_name)).map((r,idx)=>({faculty_id:9000+idx,faculty_name:r.faculty_name,dean_name:''}))];
  res.json({faculties,lecturers,invigilators,modules,students,papers,reports});
});
app.use('/api/admin', (req, res, next) => {
  const hdr = String(req.headers.authorization || '');
  const tok = hdr.startsWith('Bearer ') ? hdr.slice(7).trim() : '';
  if (!tok || tok === 'offline-admin-token') return next();
  try {
    const p = JSON.parse(Buffer.from(tok.split('.')[1] || '', 'base64url').toString('utf8'));
    if (p.role && p.role !== 'ADMIN') return res.status(403).json({ error: 'Admin privileges required.' });
  } catch {}
  next();
});
app.get('/api/admin/students', async (req,res) => { const [rows]=await pool.query('SELECT * FROM su_students ORDER BY full_name'); res.json(rows); });

app.get('/api/admin/faculties', async (req,res) => { const [rows]=await pool.query('SELECT * FROM su_faculties ORDER BY faculty_name'); res.json(rows); }); app.post('/api/admin/faculties', async (req,res) => { await pool.query('INSERT INTO su_faculties (faculty_name,dean_name) VALUES (?,?) ON DUPLICATE KEY UPDATE dean_name=VALUES(dean_name)',[req.body.faculty_name,req.body.dean_name||'']); res.json({message:'Faculty saved.'}); }); app.put('/api/admin/faculties/:id', async (req,res) => { await pool.query('UPDATE su_faculties SET faculty_name=?,dean_name=? WHERE faculty_id=?',[req.body.faculty_name,req.body.dean_name||'',req.params.id]); res.json({message:'Faculty updated.'}); }); app.put('/api/admin/lecturers/:id', async (req,res) => { await pool.query('UPDATE su_lecturers SET lecturer_name=?,faculty_name=?,email=?,courses_assigned=? WHERE lecturer_id=?',[req.body.lecturer_name,req.body.faculty_name,req.body.email||'',req.body.courses_assigned||'',req.params.id]); res.json({message:'Lecturer updated.'}); }); app.put('/api/admin/modules/:id', async (req,res) => { const m=req.body; await pool.query('UPDATE su_modules SET faculty_name=?,course_name=?,module_code=?,module_name=?,lecturer_name=?,invigilator_name=?,exam_date=?,exam_time=?,venue=? WHERE module_id=?',[m.faculty_name,m.course_name,String(m.module_code||'').toUpperCase(),m.module_name,m.lecturer_name,m.invigilator_name,m.exam_date,m.exam_time,m.venue,req.params.id]); res.json({message:'Module updated.'}); });
app.post('/api/admin/lecturers', async (req,res) => { await pool.query('INSERT INTO su_lecturers (lecturer_name,faculty_name,email,courses_assigned) VALUES (?,?,?,?)',[req.body.lecturer_name,req.body.faculty_name,req.body.email||'',req.body.courses_assigned||'']); res.json({message:'Lecturer registered.'}); });
app.post('/api/admin/staff', async (req,res) => { const uname=(req.body.username||('INV_'+String(req.body.full_name||'STAFF').replace(/[^A-Za-z0-9]/g,'').slice(0,10))).trim().toUpperCase(); await pool.query('INSERT INTO su_staff (username,full_name,password,role,security_pin) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE full_name=VALUES(full_name),role=VALUES(role)',[uname,req.body.full_name||uname,req.body.password||'invigilator@SU',req.body.role||'INVIGILATOR',req.body.security_pin||(req.body.role==='ADMIN'?'9999':'8888')]); res.json({message:'Staff / Invigilator saved.'}); }); app.put('/api/admin/invigilators/:username', async (req,res) => { await pool.query('UPDATE su_staff SET full_name=? WHERE username=?',[req.body.full_name,decodeURIComponent(req.params.username)]); res.json({message:'Invigilator updated.'}); });
app.post('/api/admin/modules', async (req,res) => { const m=req.body; await pool.query('INSERT INTO su_modules (faculty_name,course_name,module_code,module_name,lecturer_name,invigilator_name,exam_date,exam_time,venue) VALUES (?,?,?,?,?,?,?,?,?)',[m.faculty_name,m.course_name,String(m.module_code||'').toUpperCase(),m.module_name,m.lecturer_name,m.invigilator_name,m.exam_date,m.exam_time,m.venue]); res.json({message:'Module registered.'}); });

app.post('/api/admin/students', async (req,res) => {
  const s = req.body, regNo = String(s.reg_no || '').trim().toUpperCase();
  if (!regNo || !s.full_name) return res.status(400).json({ error: 'Reg No and Full Name required.' });
  try { await pool.query("ALTER TABLE su_students ADD COLUMN gender VARCHAR(20) DEFAULT 'Male'"); } catch {}
  try { await pool.query("ALTER TABLE su_students ADD COLUMN academic_year VARCHAR(30) DEFAULT '2026/2027'"); } catch {}
  try { await pool.query("ALTER TABLE su_students MODIFY COLUMN photo_url LONGTEXT"); } catch {}
  const total = Number(s.total_fees || 1850000), paid = Number(s.amount_paid ?? total);
  const cleared = !s.has_hold && isFeeCleared(paid, total);
  const gVal = (s.gender && s.gender !== 'M / F') ? String(s.gender).trim() : 'Male';
  const [exSt] = await pool.query('SELECT reg_no FROM su_students WHERE UPPER(reg_no)=?', [regNo]);
  if (exSt.length) {
    try {
      await pool.query('UPDATE su_students SET full_name=?,email=?,faculty_name=?,programme=?,fees_cleared=?,has_hold=?,permit_status=?,total_fees=?,amount_paid=?,photo_url=COALESCE(NULLIF(?,""),photo_url),trimester=?,year_of_study=?,gender=? WHERE UPPER(reg_no)=?',[String(s.full_name).trim().toUpperCase(),s.email||'',s.faculty_name||'',s.programme||'BSc. Software Engineering',cleared?1:0,s.has_hold?1:0,cleared?1:0,total,paid,s.photo_url||'',s.trimester||'Trimester I',s.year_of_study||'Year 1',gVal,regNo]);
    } catch {
      await pool.query('UPDATE su_students SET full_name=?,email=?,faculty_name=?,programme=?,fees_cleared=?,has_hold=?,permit_status=?,total_fees=?,amount_paid=?,photo_url=COALESCE(NULLIF(?,""),photo_url),trimester=?,year_of_study=? WHERE UPPER(reg_no)=?',[String(s.full_name).trim().toUpperCase(),s.email||'',s.faculty_name||'',s.programme||'BSc. Software Engineering',cleared?1:0,s.has_hold?1:0,cleared?1:0,total,paid,s.photo_url||'',s.trimester||'Trimester I',s.year_of_study||'Year 1',regNo]);
    }
  } else {
    try {
      await pool.query('INSERT INTO su_students (reg_no,full_name,email,faculty_name,programme,fees_cleared,course_registered,has_hold,permit_status,total_fees,amount_paid,photo_url,trimester,year_of_study,course_duration,year_joined,gender) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',[regNo,String(s.full_name).trim().toUpperCase(),s.email||'',s.faculty_name||'',s.programme||'BSc. Software Engineering',cleared?1:0,1,s.has_hold?1:0,cleared?1:0,total,paid,s.photo_url||'',s.trimester||'Trimester I',s.year_of_study||'Year 1',s.course_duration||'3 Years',s.year_joined||'2026',gVal]);
    } catch {
      await pool.query('INSERT INTO su_students (reg_no,full_name,email,faculty_name,programme,fees_cleared,course_registered,has_hold,permit_status,total_fees,amount_paid,photo_url,trimester,year_of_study,course_duration,year_joined) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',[regNo,String(s.full_name).trim().toUpperCase(),s.email||'',s.faculty_name||'',s.programme||'BSc. Software Engineering',cleared?1:0,1,s.has_hold?1:0,cleared?1:0,total,paid,s.photo_url||'',s.trimester||'Trimester I',s.year_of_study||'Year 1',s.course_duration||'3 Years',s.year_joined||'2026']);
    }
  }
  const papersToInsert = Array.isArray(s.papers) && s.papers.length
    ? s.papers.filter(p => p.module_code || p.module_name)
    : (s.quick_module_code && s.quick_module_name ? [{ module_code: s.quick_module_code, module_name: s.quick_module_name, lecturer_name: s.quick_lecturer, invigilator_name: s.quick_invigilator, exam_date: s.quick_date || '2026-12-15', exam_time: s.quick_time || '09:00 AM - 12:00 PM', venue: s.quick_venue || 'MAIN HALL A' }] : []);
  for (const p of papersToInsert) {
    await pool.query('INSERT INTO su_student_papers (reg_no,faculty_name,course_name,module_code,module_name,lecturer_name,invigilator_name,exam_date,exam_time,venue,paper_type) VALUES (?,?,?,?,?,?,?,?,?,?,?)',[regNo,s.faculty_name||'',s.programme||'',String(p.module_code||('MOD-' + Math.floor(100+Math.random()*900))).toUpperCase(),p.module_name||p.module_code,p.lecturer_name||'',p.invigilator_name||'',p.exam_date||'2026-12-15',p.exam_time||'09:00 AM - 12:00 PM',p.venue||'MAIN HALL A',p.paper_type||'NORMAL']);
  }
  const [savedStudent] = await pool.query('SELECT * FROM su_students WHERE UPPER(reg_no)=?', [regNo]);
  const [savedPapers] = await pool.query('SELECT * FROM su_student_papers WHERE UPPER(reg_no)=? ORDER BY exam_date ASC, id ASC', [regNo]);
  res.json({ message: 'Student registered and all modules assigned.', student: savedStudent[0], papers: savedPapers });
});

app.put('/api/admin/students/:regNo', async (req,res) => {
  const regNo=decodeURIComponent(req.params.regNo), s=req.body;
  try { await pool.query("ALTER TABLE su_students ADD COLUMN gender VARCHAR(20) DEFAULT 'Male'"); } catch {}
  try { await pool.query("ALTER TABLE su_students ADD COLUMN academic_year VARCHAR(30) DEFAULT '2026/2027'"); } catch {}
  try { await pool.query("ALTER TABLE su_students MODIFY COLUMN photo_url LONGTEXT"); } catch {}
  const total=Number(s.total_fees||1850000), paid=Number(s.amount_paid||0);
  const st = (s.permit_status===0 || s.permit_status===1 || s.permit_status===2) ? Number(s.permit_status) : ((!s.has_hold && isFeeCleared(paid,total)) ? 1 : 0);
  const gVal = String(s.gender || 'Male').trim();
  const ayVal = String(s.academic_year || '2026/2027').trim();
  try {
    await pool.query('UPDATE su_students SET full_name=?,email=?,faculty_name=?,programme=?,total_fees=?,amount_paid=?,photo_url=?,course_registered=?,has_hold=?,fees_cleared=?,permit_status=?,trimester=?,year_of_study=?,course_duration=?,year_joined=?,gender=?,academic_year=? WHERE reg_no=?',[String(s.full_name||'').toUpperCase(),s.email||'',s.faculty_name||'',s.programme||'',total,paid,s.photo_url||'',1,st===0?1:0,st>0?1:0,st,s.trimester||'Trimester I',s.year_of_study||'Year 1',s.course_duration||'3 Years',s.year_joined||'2026',gVal,ayVal,regNo]);
  } catch (err) {
    await pool.query('UPDATE su_students SET full_name=?,email=?,faculty_name=?,programme=?,total_fees=?,amount_paid=?,photo_url=?,course_registered=?,has_hold=?,fees_cleared=?,permit_status=?,trimester=?,year_of_study=?,course_duration=?,year_joined=? WHERE reg_no=?',[String(s.full_name||'').toUpperCase(),s.email||'',s.faculty_name||'',s.programme||'',total,paid,s.photo_url||'',1,st===0?1:0,st>0?1:0,st,s.trimester||'Trimester I',s.year_of_study||'Year 1',s.course_duration||'3 Years',s.year_joined||'2026',regNo]);
  }
  res.json({message:'All student permit details updated.'});
});
app.delete('/api/admin/students/:regNo', async (req,res) => {
  const regNo = decodeURIComponent(req.params.regNo);
  await pool.query('DELETE FROM su_student_papers WHERE UPPER(reg_no)=?', [regNo.toUpperCase()]);
  await pool.query('DELETE FROM su_students WHERE UPPER(reg_no)=?', [regNo.toUpperCase()]);
  res.json({ message: 'Candidate ' + regNo + ' removed from registry.' });
});

app.post('/api/admin/students/:regNo/payment', async (req,res) => { const regNo=decodeURIComponent(req.params.regNo), add=Number(req.body.amount||0); const [rows]=await pool.query('SELECT * FROM su_students WHERE reg_no=?',[regNo]); if(!rows.length)return res.status(404).json({error:'Student not found.'}); const s=rows[0], paid=Number(s.amount_paid||0)+add, cleared=paid>=Number(s.total_fees||0)?1:0; await pool.query('UPDATE su_students SET amount_paid=?,fees_cleared=?,permit_status=? WHERE reg_no=?',[paid,cleared,cleared&&s.has_hold!==1?1:0,regNo]); res.json({message:'Payment of UGX '+add.toLocaleString()+' recorded. New paid: UGX '+paid.toLocaleString()}); }); app.put('/api/admin/students/:regNo/action', async (req,res) => { const regNo=decodeURIComponent(req.params.regNo), {action,amount_paid}=req.body; const [rows]=await pool.query('SELECT * FROM su_students WHERE reg_no=?',[regNo]); if(!rows.length)return res.status(404).json({error:'Student not found.'}); const s=rows[0]; if(action==='SUSPEND')await pool.query('UPDATE su_students SET has_hold=1,permit_status=0 WHERE reg_no=?',[regNo]); if(action==='OVERRIDE')await pool.query('UPDATE su_students SET has_hold=0,permit_status=2 WHERE reg_no=?',[regNo]); if(action==='PAY'){const paid=Number(amount_paid),cleared=paid>=Number(s.total_fees)?1:0;await pool.query('UPDATE su_students SET amount_paid=?,fees_cleared=?,permit_status=? WHERE reg_no=?',[paid,cleared,cleared&&s.has_hold!==1?1:0,regNo]);} res.json({message:'Permit status updated.'}); });

app.post('/api/admin/permits/:regNo/papers', async (req,res) => { const p=req.body,regNo=decodeURIComponent(req.params.regNo); await pool.query('INSERT INTO su_student_papers (reg_no,faculty_name,course_name,module_code,module_name,lecturer_name,invigilator_name,exam_date,exam_time,venue,paper_type) VALUES (?,?,?,?,?,?,?,?,?,?,?)',[regNo,p.faculty_name,p.course_name,String(p.module_code||('MOD-' + Math.floor(100+Math.random()*900))).toUpperCase(),p.module_name||p.module_code,p.lecturer_name,p.invigilator_name,p.exam_date,p.exam_time,p.venue,p.paper_type||'NORMAL']); res.json({message:'Paper assigned.'}); });
app.put('/api/admin/permits/papers/:id', async (req,res) => { const p=req.body; await pool.query('UPDATE su_student_papers SET faculty_name=?,course_name=?,module_code=?,module_name=?,lecturer_name=?,invigilator_name=?,exam_date=?,exam_time=?,venue=?,paper_type=? WHERE id=?',[p.faculty_name,p.course_name,String(p.module_code||('MOD-' + Math.floor(100+Math.random()*900))).toUpperCase(),p.module_name||p.module_code,p.lecturer_name,p.invigilator_name,p.exam_date,p.exam_time,p.venue,p.paper_type||'NORMAL',req.params.id]); res.json({message:'Permit paper updated.'}); });
app.delete('/api/admin/permits/papers/:id', async (req,res) => { await pool.query('DELETE FROM su_student_papers WHERE id=?',[req.params.id]); res.json({message:'Paper removed.'}); });

let SU_FEE_POLICY = { phaseName: 'MODULE ONE EXAMS', minPercent: 60 }; const isFeeCleared = (paid, total) => { const t = Number(total || 1850000), p = Number(paid || 0); return t <= 0 ? true : ((p / t) * 100) >= Number(SU_FEE_POLICY.minPercent || 60); }; const SU_GOV_LOGS = []; const SU_ALERTS = []; app.get('/api/admin/governance', (req, res) => res.json({ govLogs: SU_GOV_LOGS.slice(0, 100), alerts: SU_ALERTS.slice(0, 100) })); app.get('/api/invigilator/offline-roster', async (req, res) => { const [st] = await pool.query('SELECT * FROM su_students'); const [pp] = await pool.query('SELECT * FROM su_student_papers'); res.json({ students: st.map(s => ({ ...s, ...makePermitSecurity(s) })), papers: pp, policy: SU_FEE_POLICY }); }); const SU_PAYMENT_LEDGER = [];
app.get('/api/finance/ledger', async (req, res) => {
  const [st] = await pool.query('SELECT reg_no, full_name, faculty_name, programme, gender, photo_url, total_fees, amount_paid, permit_status FROM su_students ORDER BY full_name ASC');
  res.json({ students: st, payments: SU_PAYMENT_LEDGER.slice(0, 200), policy: SU_FEE_POLICY });
});
app.post('/api/finance/payment-webhook', async (req, res) => {
  const regNo = String(req.body.reg_no || '').trim().toUpperCase();
  const amt = Number(req.body.amount || 0);
  const provider = String(req.body.provider || 'MTN MOMO').trim().toUpperCase();
  const payDate = String(req.body.payment_date || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const txRef = String(req.body.tx_ref || ('TX-' + Date.now())).toUpperCase();
  if (!regNo || amt <= 0) return res.status(400).json({ error: 'Valid Student Reg No and positive amount required.' });
  const [rows] = await pool.query('SELECT * FROM su_students WHERE UPPER(TRIM(reg_no))=?', [regNo]);
  if (!rows.length) return res.status(404).json({ error: 'Student not found.' });
  const s = rows[0];
  const newPaid = Number(s.amount_paid || 0) + amt;
  const ok = !s.has_hold && isFeeCleared(newPaid, s.total_fees);
  const newStatus = Number(s.permit_status) === 2 ? 2 : (ok ? 1 : 0);
  await pool.query('UPDATE su_students SET amount_paid=?, fees_cleared=?, permit_status=? WHERE reg_no=?', [newPaid, ok ? 1 : 0, newStatus, s.reg_no]);
  const receipt = { id: txRef, reg_no: s.reg_no, full_name: s.full_name, amount: amt, total_paid: newPaid, total_fees: Number(s.total_fees || 1850000), payment_date: payDate, provider, tx_ref: txRef, permit_status: newStatus };
  SU_PAYMENT_LEDGER.unshift(receipt);
  SU_GOV_LOGS.unshift({ time: new Date().toISOString(), action: 'PAYMENT RECONCILED (' + provider + ')', reg_no: s.reg_no, detail: 'UGX ' + amt.toLocaleString() + ' on ' + payDate + ' | Ref: ' + txRef + ' | New Paid: UGX ' + newPaid.toLocaleString(), actor: provider });
  if (newStatus === 1) SU_ALERTS.unshift({ time: new Date().toISOString(), reg_no: s.reg_no, channel: 'SMS / EMAIL', message: 'Dear ' + s.full_name + ', payment of UGX ' + amt.toLocaleString() + ' via ' + provider + ' on ' + payDate + ' received. Exam Permit is now CLEARED.' });
  res.json({ message: 'Payment of UGX ' + amt.toLocaleString() + ' via ' + provider + ' recorded on ' + payDate + '. Eligibility: ' + (newStatus ? 'CLEARED' : 'PENDING THRESHOLD'), receipt, student: { ...s, amount_paid: newPaid, permit_status: newStatus } });
});
app.get('/api/policy', (req, res) => res.json(SU_FEE_POLICY)); app.post('/api/admin/policy', async (req, res) => { const pct = Math.max(0, Math.min(100, Number(req.body.minPercent ?? 60))); const phase = String(req.body.phaseName || (pct >= 100 ? 'FINAL TRIMESTER EXAMS' : pct >= 80 ? 'MODULE TWO EXAMS' : 'MODULE ONE EXAMS')).trim().toUpperCase(); SU_FEE_POLICY = { phaseName: phase, minPercent: pct }; const [st] = await pool.query('SELECT reg_no, total_fees, amount_paid, has_hold, permit_status FROM su_students'); for (const r of st) { if (Number(r.permit_status) === 2) continue; const ok = !r.has_hold && isFeeCleared(r.amount_paid, r.total_fees); await pool.query('UPDATE su_students SET fees_cleared=?, permit_status=? WHERE reg_no=?', [ok ? 1 : 0, ok ? 1 : 0, r.reg_no]); } res.json({ message: 'Policy updated: ' + phase + ' (' + pct + '% required). All permits recalculated!', policy: SU_FEE_POLICY }); });
app.get('/api/student/:regNo', async (req,res) => { const regNo=decodeURIComponent(req.params.regNo); const [rows]=await pool.query('SELECT * FROM su_students WHERE UPPER(reg_no)=UPPER(?)',[regNo]); if(!rows.length)return res.status(404).json({error:'Student not found.'}); const [rawP]=await pool.query('SELECT * FROM su_student_papers WHERE UPPER(reg_no)=UPPER(?) ORDER BY exam_date ASC, id ASC',[regNo]); const today=todayEAT(); const papers=rawP.map(p=>({...p, paper_qr_token: buildPaperQrToken(rows[0], p), is_expired: Boolean(String(p.exam_date||'').slice(0,10) && String(p.exam_date||'').slice(0,10) < today)})); const sec = makePermitSecurity(rows[0]); res.json({student:{...rows[0], ...sec, policy: SU_FEE_POLICY, alerts: SU_ALERTS.filter(a=>a.reg_no===rows[0].reg_no)},papers}); });

app.post('/api/invigilator/verify', async (req,res) => {
  const fullRaw = String(req.body.qrToken || '').trim();
  const venue = String(req.body.venue || 'MAIN HALL').trim().toUpperCase();
  const manual = Boolean(req.body.manualOverride);
  const lineMatch = fullRaw.match(/VERIFY-TOKEN:\s*([^\r\n]+)/i); const tokMatch = lineMatch ? [null, lineMatch[1].trim()] : fullRaw.match(/(SU-(?:SEC|PAPER)\|[^\s\r\n]+)/i);
  const raw = tokMatch ? tokMatch[1].toUpperCase() : fullRaw.toUpperCase();
  let regNo = raw, targetPaperId = null, targetModCode = null;
  const isPaper = raw.startsWith('SU-PAPER|');
  if (isPaper) {
    const parts = raw.split('|');
    regNo = parts[1] || '';
    targetPaperId = parts[2] || '';
    targetModCode = parts[3] || '';
  } else if (raw.startsWith('SU-SEC|')) {
    const parts = raw.split('|');
    regNo = parts[1] || '';
  } else if (!manual) {
    await pool.query('INSERT INTO su_audit_logs (reg_no,qr_token,result,venue) VALUES ("FORGED-QR",?,"FORGED ATTEMPT",?)', [raw.slice(0, 60), venue]);
    return res.status(403).json({ valid: false, forged: true, message: 'INVALID / UNOFFICIAL QR CODE: Not signed by Seeta University Registry!' });
  }
  const [rows] = await pool.query('SELECT * FROM su_students WHERE UPPER(reg_no)=?', [regNo]);
  if (!rows.length) {
    await pool.query('INSERT INTO su_audit_logs (reg_no,qr_token,result,venue) VALUES ("UNKNOWN",?,"DENIED",?)', [raw.slice(0, 60), venue]);
    return res.status(404).json({ valid: false, message: 'Invalid or unregistered permit.' });
  }
  const s = rows[0], sec = makePermitSecurity(s);
  const [rawPapers] = await pool.query('SELECT * FROM su_student_papers WHERE UPPER(reg_no)=? ORDER BY exam_date ASC, id ASC', [s.reg_no]);
  const today = todayEAT();
  const papers = rawPapers.map(p => ({ ...p, paper_qr_token: buildPaperQrToken(s, p), is_expired: Boolean(String(p.exam_date || '').slice(0, 10) && String(p.exam_date || '').slice(0, 10) < today) }));
  if (!manual) {
    if (isPaper) {
      const tp = papers.find(p => String(p.id) === String(targetPaperId) || String(p.module_code).toUpperCase() === String(targetModCode));
      if (!tp || buildPaperQrToken(s, tp) !== raw) {
        await pool.query('INSERT INTO su_audit_logs (reg_no,qr_token,result,venue) VALUES (?,?,"FORGED SIGNATURE",?)', [s.reg_no, raw.slice(0, 60), venue]);
        return res.status(403).json({ valid: false, forged: true, message: 'INVALID QR SIGNATURE: Permit tampered or altered!' });
      }
      if (tp.is_expired) {
        await pool.query('INSERT INTO su_audit_logs (reg_no,qr_token,result,venue) VALUES (?,?,"EXPIRED PERMIT",?)', [s.reg_no, sec.security_serial, venue]);
        return res.status(403).json({ valid: false, outOfService: true, message: 'OUT OF SERVICE: Exam date (' + String(tp.exam_date).slice(0, 10) + ') has passed.', student: { ...s, ...sec }, papers });
      }
    } else if (raw !== sec.secure_qr_token) {
      await pool.query('INSERT INTO su_audit_logs (reg_no,qr_token,result,venue) VALUES (?,?,"FORGED SIGNATURE",?)', [s.reg_no, raw.slice(0, 60), venue]);
      return res.status(403).json({ valid: false, forged: true, message: 'INVALID QR SIGNATURE: Permit tampered or altered!' });
    }
  }
  if (papers.length > 0 && papers.every(p => p.is_expired)) {
    await pool.query('INSERT INTO su_audit_logs (reg_no,qr_token,result,venue) VALUES (?,?,"EXPIRED PERMIT",?)', [s.reg_no, sec.security_serial, venue]);
    return res.status(403).json({ valid: false, outOfService: true, message: 'OUT OF SERVICE: All scheduled exam dates on this permit have passed.', student: { ...s, ...sec }, papers });
  }
  if (s.permit_status === 0) {
    await pool.query('INSERT INTO su_audit_logs (reg_no,qr_token,result,venue) VALUES (?,?,"DENIED",?)', [s.reg_no, sec.security_serial, venue]);
    return res.status(403).json({ valid: false, message: 'Permit suspended or fees uncleared.', student: { ...s, ...sec }, papers });
  }
  await pool.query('UPDATE su_students SET attended_exam=1 WHERE reg_no=?', [s.reg_no]);
  await pool.query('INSERT INTO su_audit_logs (reg_no,qr_token,result,venue) VALUES (?,?,"APPROVED",?)', [s.reg_no, sec.security_serial, venue]);
  res.json({ valid: true, message: 'VALID PERMIT VERIFIED: ' + s.full_name + ' (' + s.reg_no + ')', student: { ...s, ...sec }, papers });
});

app.post('/api/invigilator/reports', async (req,res) => { const r=req.body; await pool.query('INSERT INTO su_exam_reports (invigilator_name,faculty_name,module_code,module_name,venue,exam_date,present_count,absent_count,malpractice_notes,general_remarks) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',[r.invigilator_name,r.faculty_name,r.module_code,r.module_name,r.venue,r.exam_date,Number(r.present_count||0),Number(r.absent_count||0),r.malpractice_notes||'None',r.general_remarks||'Smooth']); res.json({message:'Exam report sent to the Academic Registrar.'}); });
app.get('/api/admin/reports', async (req,res) => { const [rows]=await pool.query('SELECT * FROM su_exam_reports ORDER BY submitted_at DESC'); res.json(rows); });
app.get('/api/reports/summary', async (req,res) => { const [[total]]=await pool.query('SELECT COUNT(*) AS total FROM su_students'); const [[eligible]]=await pool.query('SELECT COUNT(*) AS eligible FROM su_students WHERE permit_status IN (1,2)'); const [[overrides]]=await pool.query('SELECT COUNT(*) AS overrides FROM su_students WHERE permit_status=2'); const [[suspended]]=await pool.query('SELECT COUNT(*) AS suspended FROM su_students WHERE permit_status=0'); const [logs]=await pool.query('SELECT * FROM su_audit_logs ORDER BY scan_time DESC LIMIT 100'); res.json({totalStudents:total.total,eligible:eligible.eligible,overrides:overrides.overrides,suspended:suspended.suspended,logs}); });
app.post('/api/invigilator/reset-session', async (req,res) => { await pool.query('UPDATE su_students SET attended_exam=0'); await pool.query('DELETE FROM su_audit_logs'); res.json({message:'New exam session started.'}); });

app.get('*', (req, res) => { if (!req.path.startsWith('/api')) res.sendFile(path.join(__dirname, '../frontend/dist/index.html')); }); const PORT=Number(process.env.PORT||5000);
(async () => {
  try { await pool.query("ALTER TABLE su_students ADD COLUMN gender VARCHAR(20) DEFAULT 'Male'"); } catch {}
  try { await pool.query("ALTER TABLE su_students ADD COLUMN academic_year VARCHAR(30) DEFAULT '2026/2027'"); } catch {}
  try { await pool.query("ALTER TABLE su_students MODIFY COLUMN photo_url LONGTEXT"); } catch {}
  try { await pool.query("UPDATE su_students SET gender='Male' WHERE gender IS NULL OR gender='' OR gender='M / F'"); } catch {}
})();
app.listen(PORT,'0.0.0.0',()=>console.log('Seeta University API running on http://0.0.0.0:'+PORT));



















const keepAlivePing = () => { const u = process.env.RENDER_EXTERNAL_URL || 'https://onrender.com'; fetch(u + '/api/health').catch(() => {}); }; setInterval(keepAlivePing, 4 * 60 * 1000);
