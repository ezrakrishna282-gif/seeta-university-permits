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
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: 'seeta_permits',
  waitForConnections: true,
  connectionLimit: 10
});
const SECRET = process.env.QR_SECRET_KEY || 'seeta_uni_super_secret_2026';

(async () => {
  const tables = [
    "CREATE TABLE IF NOT EXISTS su_staff (username VARCHAR(50) PRIMARY KEY, full_name VARCHAR(120) DEFAULT '', password VARCHAR(100) NOT NULL, role VARCHAR(20) NOT NULL, security_pin VARCHAR(20) DEFAULT '9999')",
    "CREATE TABLE IF NOT EXISTS su_faculties (faculty_id INT AUTO_INCREMENT PRIMARY KEY, faculty_name VARCHAR(150) UNIQUE NOT NULL, dean_name VARCHAR(120) DEFAULT '')",
    "CREATE TABLE IF NOT EXISTS su_lecturers (lecturer_id INT AUTO_INCREMENT PRIMARY KEY, lecturer_name VARCHAR(120) NOT NULL, faculty_name VARCHAR(150) NOT NULL, email VARCHAR(120) DEFAULT '')",
    "CREATE TABLE IF NOT EXISTS su_modules (module_id INT AUTO_INCREMENT PRIMARY KEY, faculty_name VARCHAR(150), course_name VARCHAR(150), module_code VARCHAR(30), module_name VARCHAR(150), lecturer_name VARCHAR(120), invigilator_name VARCHAR(120), exam_date DATE, exam_time VARCHAR(40), venue VARCHAR(100))",
    "CREATE TABLE IF NOT EXISTS su_students (reg_no VARCHAR(30) PRIMARY KEY, full_name VARCHAR(100) NOT NULL, email VARCHAR(120) DEFAULT '', faculty_name VARCHAR(150) DEFAULT 'Faculty of Engineering and Technology', programme VARCHAR(120) DEFAULT 'BSc. Software Engineering', fees_cleared TINYINT DEFAULT 1, course_registered TINYINT DEFAULT 1, has_hold TINYINT DEFAULT 0, permit_status TINYINT DEFAULT 1, attended_exam TINYINT DEFAULT 0, total_fees DECIMAL(12,2) DEFAULT 1850000, amount_paid DECIMAL(12,2) DEFAULT 1850000, photo_url TEXT, custom_password VARCHAR(100) DEFAULT NULL)",
    "CREATE TABLE IF NOT EXISTS su_student_papers (id INT AUTO_INCREMENT PRIMARY KEY, reg_no VARCHAR(30) NOT NULL, faculty_name VARCHAR(150), course_name VARCHAR(150), module_code VARCHAR(30), module_name VARCHAR(150), lecturer_name VARCHAR(120), invigilator_name VARCHAR(120), exam_date DATE, exam_time VARCHAR(40), venue VARCHAR(100))",
    "CREATE TABLE IF NOT EXISTS su_exam_reports (report_id INT AUTO_INCREMENT PRIMARY KEY, invigilator_name VARCHAR(120), faculty_name VARCHAR(150), module_code VARCHAR(30), module_name VARCHAR(150), venue VARCHAR(100), exam_date DATE, present_count INT DEFAULT 0, absent_count INT DEFAULT 0, malpractice_notes TEXT, general_remarks TEXT, submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)",
    "CREATE TABLE IF NOT EXISTS su_audit_logs (log_id INT AUTO_INCREMENT PRIMARY KEY, reg_no VARCHAR(30), qr_token VARCHAR(100), result VARCHAR(30), venue VARCHAR(100), scan_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP)"
  ];
  try {
    for (const sql of tables) await pool.query(sql);
    await pool.query("INSERT IGNORE INTO su_staff (username,full_name,password,role,security_pin) VALUES ('ADMIN','System Administrator','admin@SU','ADMIN','9999'),('INVIGILATOR','Dr. Sarah Namukasa','invigilator@SU','INVIGILATOR','8888')");
    await pool.query("INSERT IGNORE INTO su_faculties (faculty_name,dean_name) VALUES ('Faculty of Engineering and Technology','Dr. Ssekandi Robert'),('Faculty of Business and Management','CPA Nakato Grace')");
  } catch (err) { console.error('Database initialization:', err.message); }
})();

app.get('/api/health', async (req,res) => { try { await pool.query('SELECT 1'); res.json({status:'OK'}); } catch(e){res.status(500).json({error:e.message});} });

app.post('/api/portal/login', async (req,res) => {
  const {panel,username,password}=req.body;
  const u=(username||'').trim(), p=(password||'').trim();
  if(panel==='ADMIN'||panel==='INVIGILATOR') {
    const [rows]=await pool.query('SELECT * FROM su_staff WHERE username=? AND password=? AND role=?',[u,p,panel]);
    if(!rows.length)return res.status(401).json({error:'Invalid credentials.'});
    const s=rows[0]; return res.json({token:jwt.sign({role:panel},SECRET,{expiresIn:'8h'}),role:panel,name:s.full_name||u});
  }
  const [rows]=await pool.query('SELECT * FROM su_students WHERE LOWER(full_name)=LOWER(?)',[u]);
  if(!rows.length)return res.status(404).json({error:'Student name not found.'});
  const s=rows[0];
  const valid=s.custom_password?p===s.custom_password:p.toUpperCase()===s.reg_no.toUpperCase();
  if(!valid)return res.status(401).json({error:'Invalid password.'});
  res.json({token:jwt.sign({role:'STUDENT',regNo:s.reg_no},SECRET,{expiresIn:'4h'}),role:'STUDENT',regNo:s.reg_no,name:s.full_name});
});

app.post('/api/portal/change-password', async (req,res) => {
  const {panel,username,currentPassword,newPassword}=req.body;
  const u=(username||'').trim();
  if(!newPassword||newPassword.length<4)return res.status(400).json({error:'Min 4 characters.'});
  if(panel==='ADMIN'||panel==='INVIGILATOR') {
    const [rows]=await pool.query('SELECT * FROM su_staff WHERE username=? AND password=? AND role=?',[u,currentPassword,panel]);
    if(!rows.length)return res.status(401).json({error:'Current credentials incorrect.'});
    await pool.query('UPDATE su_staff SET password=? WHERE username=?',[newPassword,u]);
    return res.json({message:'Password updated.'});
  }
  const [rows]=await pool.query('SELECT * FROM su_students WHERE LOWER(full_name)=LOWER(?)',[u]);
  if(!rows.length)return res.status(404).json({error:'Student not found.'});
  const s=rows[0]; const valid=s.custom_password?currentPassword===s.custom_password:currentPassword.toUpperCase()===s.reg_no.toUpperCase();
  if(!valid)return res.status(401).json({error:'Current password incorrect.'});
  await pool.query('UPDATE su_students SET custom_password=? WHERE reg_no=?',[newPassword,s.reg_no]); res.json({message:'Password updated.'});
});

app.post('/api/portal/forgot-password', async (req,res) => {
  const {panel,username,verificationValue,newPassword}=req.body; const u=(username||'').trim(),v=(verificationValue||'').trim();
  if(!newPassword||newPassword.length<4)return res.status(400).json({error:'Min 4 characters.'});
  if(panel==='ADMIN'||panel==='INVIGILATOR') {
    const [rows]=await pool.query('SELECT * FROM su_staff WHERE username=? AND security_pin=? AND role=?',[u,v,panel]);
    if(!rows.length)return res.status(401).json({error:'Invalid Directorate PIN.'});
    await pool.query('UPDATE su_staff SET password=? WHERE username=?',[newPassword,u]); return res.json({message:'Password reset.'});
  }
  const [rows]=await pool.query('SELECT * FROM su_students WHERE LOWER(full_name)=LOWER(?) AND (UPPER(reg_no)=UPPER(?) OR LOWER(email)=LOWER(?))',[u,v,v]);
  if(!rows.length)return res.status(401).json({error:'Name must match Reg No or Email.'});
  await pool.query('UPDATE su_students SET custom_password=? WHERE reg_no=?',[newPassword,rows[0].reg_no]); res.json({message:'Password reset.'});
});

app.post('/api/admin/upload-photo', upload.single('photo'), (req,res) => { if(!req.file)return res.status(400).json({error:'No photo.'}); res.json({photoUrl:'http://localhost:5000/uploads/'+req.file.filename}); });

app.get('/api/admin/registry', async (req,res) => {
  const [faculties]=await pool.query('SELECT * FROM su_faculties ORDER BY faculty_name');
  const [lecturers]=await pool.query('SELECT * FROM su_lecturers ORDER BY lecturer_name');
  const [invigilators]=await pool.query('SELECT username,full_name FROM su_staff WHERE role="INVIGILATOR"');
  const [modules]=await pool.query('SELECT * FROM su_modules ORDER BY exam_date');
  const [students]=await pool.query('SELECT * FROM su_students ORDER BY reg_no');
  const [papers]=await pool.query('SELECT * FROM su_student_papers ORDER BY exam_date');
  const [reports]=await pool.query('SELECT * FROM su_exam_reports ORDER BY submitted_at DESC');
  res.json({faculties,lecturers,invigilators,modules,students,papers,reports});
});
app.get('/api/admin/students', async (req,res) => { const [rows]=await pool.query('SELECT * FROM su_students ORDER BY full_name'); res.json(rows); });

app.post('/api/admin/faculties', async (req,res) => { await pool.query('INSERT IGNORE INTO su_faculties (faculty_name,dean_name) VALUES (?,?)',[req.body.faculty_name,req.body.dean_name||'']); res.json({message:'Faculty registered.'}); });
app.post('/api/admin/lecturers', async (req,res) => { await pool.query('INSERT INTO su_lecturers (lecturer_name,faculty_name,email) VALUES (?,?,?)',[req.body.lecturer_name,req.body.faculty_name,req.body.email||'']); res.json({message:'Lecturer registered.'}); });
app.post('/api/admin/staff', async (req,res) => { await pool.query('INSERT INTO su_staff (username,full_name,password,role,security_pin) VALUES (?,?,?,?,?)',[req.body.username.trim().toUpperCase(),req.body.full_name||req.body.username,req.body.password,req.body.role,req.body.security_pin||(req.body.role==='ADMIN'?'9999':'8888')]); res.json({message:'Staff account created.'}); });
app.post('/api/admin/modules', async (req,res) => { const m=req.body; await pool.query('INSERT INTO su_modules (faculty_name,course_name,module_code,module_name,lecturer_name,invigilator_name,exam_date,exam_time,venue) VALUES (?,?,?,?,?,?,?,?,?)',[m.faculty_name,m.course_name,String(m.module_code||'').toUpperCase(),m.module_name,m.lecturer_name,m.invigilator_name,m.exam_date,m.exam_time,m.venue]); res.json({message:'Module registered.'}); });

app.post('/api/admin/students', async (req,res) => {
  const s=req.body, regNo=String(s.reg_no||'').trim().toUpperCase(), total=Number(s.total_fees||1850000), paid=Number(s.amount_paid||0), cleared=paid>=total?1:0;
  if(!regNo||!s.full_name)return res.status(400).json({error:'Registration number and full name are required.'});
  await pool.query('INSERT INTO su_students (reg_no,full_name,email,faculty_name,programme,fees_cleared,course_registered,has_hold,permit_status,total_fees,amount_paid,photo_url) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',[regNo,String(s.full_name).trim().toUpperCase(),s.email||'',s.faculty_name||'',s.programme||'BSc. Software Engineering',cleared,1,s.has_hold?1:0,cleared?1:0,total,paid,s.photo_url||'']);
  if(Array.isArray(s.selectedModuleIds))for(const id of s.selectedModuleIds){const [mods]=await pool.query('SELECT * FROM su_modules WHERE module_id=?',[id]); if(mods.length){const m=mods[0];await pool.query('INSERT INTO su_student_papers (reg_no,faculty_name,course_name,module_code,module_name,lecturer_name,invigilator_name,exam_date,exam_time,venue) VALUES (?,?,?,?,?,?,?,?,?,?)',[regNo,m.faculty_name,m.course_name,m.module_code,m.module_name,m.lecturer_name,m.invigilator_name,m.exam_date,m.exam_time,m.venue]);}}
  res.json({message:'Student registered and papers assigned.'});
});

app.put('/api/admin/students/:regNo', async (req,res) => { const regNo=decodeURIComponent(req.params.regNo), s=req.body; await pool.query('UPDATE su_students SET full_name=?,email=?,faculty_name=?,programme=?,total_fees=?,amount_paid=?,photo_url=?,course_registered=?,has_hold=? WHERE reg_no=?',[String(s.full_name||'').toUpperCase(),s.email||'',s.faculty_name||'',s.programme||'',Number(s.total_fees||0),Number(s.amount_paid||0),s.photo_url||'',s.course_registered?1:0,s.has_hold?1:0,regNo]); res.json({message:'Student updated.'}); });
app.put('/api/admin/students/:regNo/action', async (req,res) => { const regNo=decodeURIComponent(req.params.regNo), {action,amount_paid}=req.body; const [rows]=await pool.query('SELECT * FROM su_students WHERE reg_no=?',[regNo]); if(!rows.length)return res.status(404).json({error:'Student not found.'}); const s=rows[0]; if(action==='SUSPEND')await pool.query('UPDATE su_students SET has_hold=1,permit_status=0 WHERE reg_no=?',[regNo]); if(action==='OVERRIDE')await pool.query('UPDATE su_students SET has_hold=0,permit_status=2 WHERE reg_no=?',[regNo]); if(action==='PAY'){const paid=Number(amount_paid),cleared=paid>=Number(s.total_fees)?1:0;await pool.query('UPDATE su_students SET amount_paid=?,fees_cleared=?,permit_status=? WHERE reg_no=?',[paid,cleared,cleared&&s.has_hold!==1?1:0,regNo]);} res.json({message:'Permit status updated.'}); });

app.post('/api/admin/permits/:regNo/papers', async (req,res) => { const p=req.body,regNo=decodeURIComponent(req.params.regNo); await pool.query('INSERT INTO su_student_papers (reg_no,faculty_name,course_name,module_code,module_name,lecturer_name,invigilator_name,exam_date,exam_time,venue) VALUES (?,?,?,?,?,?,?,?,?,?)',[regNo,p.faculty_name,p.course_name,String(p.module_code||'').toUpperCase(),p.module_name,p.lecturer_name,p.invigilator_name,p.exam_date,p.exam_time,p.venue]); res.json({message:'Paper assigned.'}); });
app.put('/api/admin/permits/papers/:id', async (req,res) => { const p=req.body; await pool.query('UPDATE su_student_papers SET faculty_name=?,course_name=?,module_code=?,module_name=?,lecturer_name=?,invigilator_name=?,exam_date=?,exam_time=?,venue=? WHERE id=?',[p.faculty_name,p.course_name,String(p.module_code||'').toUpperCase(),p.module_name,p.lecturer_name,p.invigilator_name,p.exam_date,p.exam_time,p.venue,req.params.id]); res.json({message:'Permit paper updated.'}); });
app.delete('/api/admin/permits/papers/:id', async (req,res) => { await pool.query('DELETE FROM su_student_papers WHERE id=?',[req.params.id]); res.json({message:'Paper removed.'}); });

app.get('/api/student/:regNo', async (req,res) => { const regNo=decodeURIComponent(req.params.regNo); const [rows]=await pool.query('SELECT * FROM su_students WHERE UPPER(reg_no)=UPPER(?)',[regNo]); if(!rows.length)return res.status(404).json({error:'Student not found.'}); const [papers]=await pool.query('SELECT * FROM su_student_papers WHERE UPPER(reg_no)=UPPER(?) ORDER BY exam_date,exam_time',[regNo]); res.json({student:rows[0],papers}); });

app.post('/api/invigilator/verify', async (req,res) => { const qr=String(req.body.qrToken||'').trim().toUpper(), venue=String(req.body.venue||'MAIN HALL').trim().toUpper(); const [rows]=await pool.query('SELECT * FROM su_students WHERE UPPER(reg_no)=?',[qr]); if(!rows.length){await pool.query('INSERT INTO su_audit_logs (reg_no,qr_token,result,venue) VALUES ("UNKNOWN",?,"DENIED",?)',[qr,venue]);return res.status(404).json({valid:false,message:'Invalid QR token.'});} const s=rows[0],[papers]=await pool.query('SELECT * FROM su_student_papers WHERE reg_no=? ORDER BY exam_date',[s.reg_no]); if(s.permit_status===0){await pool.query('INSERT INTO su_audit_logs (reg_no,qr_token,result,venue) VALUES (?,?,"DENIED",?)',[s.reg_no,qr,venue]);return res.status(403).json({valid:false,message:'Permit suspended or fees uncleared.',student:s,papers});} if(s.attended_exam===1){await pool.query('INSERT INTO su_audit_logs (reg_no,qr_token,result,venue) VALUES (?,?,"ALREADY USED",?)',[s.reg_no,qr,venue]);return res.status(409).json({valid:false,duplicate:true,message:'Permit already used.',student:s,papers});} await pool.query('UPDATE su_students SET attended_exam=1 WHERE reg_no=?',[s.reg_no]); await pool.query('INSERT INTO su_audit_logs (reg_no,qr_token,result,venue) VALUES (?,?,"APPROVED",?)',[s.reg_no,qr,venue]); res.json({valid:true,message:'VERIFIED: Student may sit the examination.',student:s,papers}); });

app.post('/api/invigilator/reports', async (req,res) => { const r=req.body; await pool.query('INSERT INTO su_exam_reports (invigilator_name,faculty_name,module_code,module_name,venue,exam_date,present_count,absent_count,malpractice_notes,general_remarks) VALUES (?,?,?,?,?,?,?,?,?,?)',[r.invigilator_name,r.faculty_name,r.module_code,r.module_name,r.venue,r.exam_date,Number(r.present_count||0),Number(r.absent_count||0),r.malpractice_notes||'None',r.general_remarks||'Smooth']); res.json({message:'Exam report sent to the Academic Registrar.'}); });
app.get('/api/admin/reports', async (req,res) => { const [rows]=await pool.query('SELECT * FROM su_exam_reports ORDER BY submitted_at DESC'); res.json(rows); });
app.get('/api/reports/summary', async (req,res) => { const [[total]]=await pool.query('SELECT COUNT(*) AS total FROM su_students'); const [[eligible]]=await pool.query('SELECT COUNT(*) AS eligible FROM su_students WHERE permit_status IN (1,2)'); const [[overrides]]=await pool.query('SELECT COUNT(*) AS overrides FROM su_students WHERE permit_status=2'); const [[suspended]]=await pool.query('SELECT COUNT(*) AS suspended FROM su_students WHERE permit_status=0'); const [logs]=await pool.query('SELECT * FROM su_audit_logs ORDER BY scan_time DESC LIMIT 100'); res.json({totalStudents:total.total,eligible:eligible.eligible,overrides:overrides.overrides,suspended:suspended.suspended,logs}); });
app.post('/api/invigilator/reset-session', async (req,res) => { await pool.query('UPDATE su_students SET attended_exam=0'); await pool.query('DELETE FROM su_audit_logs'); res.json({message:'New exam session started.'}); });

const PORT=Number(process.env.PORT||5000);
app.listen(PORT,'0.0.0.0',()=>console.log('Seeta University API running on http://localhost:'+PORT));
Set-Content ".github\workflows\build-apk.yml" "name: Build Android APK`non: [push, workflow_dispatch]`njobs:`n  build:`n    runs-on: ubuntu-latest`n    steps:`n      - uses: actions/checkout@v4`n      - uses: actions/setup-node@v4`n        with:`n          node-version: 22`n      - uses: actions/setup-java@v4`n        with:`n          distribution: temurin`n          java-version: 21`n      - run: cd frontend && rm -rf node_modules && npm install --no-audit --no-fund && npx cap sync android`n      - run: cd frontend/android && chmod +x gradlew && ./gradlew assembleRelease`n      - run: keytool -genkey -v -keystore seeta.keystore -alias seeta -keyalg RSA -keysize 2048 -validity 10000 -storepass seeta2026 -keypass seeta2026 -dname `"CN=Seeta University,O=Seeta,C=UG`" && APKSIGNER=`$(find `$ANDROID_HOME/build-tools -name apksigner | sort -V | tail -n 1) && `$APKSIGNER sign --ks seeta.keystore --ks-pass pass:seeta2026 --key-pass pass:seeta2026 --out Seeta-University-Permits.apk frontend/android/app/build/outputs/apk/release/app-release-unsigned.apk`n      - uses: actions/upload-artifact@v4`n        with:`n          name: Seeta-University-Permits-APK`n          path: Seeta-University-Permits.apk" -Encoding UTF8; $env:Path += ";C:\Program Files\Git\cmd;C:\Program Files (x86)\Git\cmd;$env:LOCALAPPDATA\Programs\Git\cmd"; git add .github/workflows/build-apk.yml; git commit -m "Sign release Android APK with apksigner for universal Android installation"; git push -u origin main
