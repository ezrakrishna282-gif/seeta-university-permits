require('dotenv').config();
const express = require('express');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { all, dataDir, get, initDB, run, transaction } = require('./db');

const app = express();
const port = Number(process.env.PORT ?? 5000);
const secret = process.env.QR_SECRET_KEY || 'seeta_uni_local_change_this_secret';
const uploadsPath = path.join(dataDir, 'uploads');
fs.mkdirSync(uploadsPath, { recursive: true });

app.use(express.json({ limit: '2mb' }));
app.use(cors({ origin: true }));
app.use('/uploads', express.static(uploadsPath, { fallthrough: false }));

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, callback) => callback(null, uploadsPath),
    filename: (_req, file, callback) => callback(null, `student-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${path.extname(file.originalname).toLowerCase()}`)
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, callback) => callback(null, /^image\/(jpeg|png|webp)$/.test(file.mimetype))
});

const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
const verifyAuth = (roles = []) => (req, res, next) => {
  const authorization = req.headers.authorization || '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  if (!token) return res.status(401).json({ error: 'Please sign in again.' });
  try {
    const user = jwt.verify(token, secret);
    if (roles.length && !roles.includes(user.role)) return res.status(403).json({ error: 'Access denied.' });
    req.user = user;
    next();
  } catch {
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
  }
};

const clean = (value) => String(value ?? '').trim();
const dateOnly = (value) => value instanceof Date ? value.toISOString().slice(0, 10) : String(value ?? '').slice(0, 10);
const hashPassword = (password) => {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
};
const passwordMatches = (password, stored) => {
  if (!stored) return false;
  if (stored.startsWith('scrypt$')) {
    const [, salt, hash] = stored.split('$');
    if (!salt || !hash) return false;
    const candidate = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(hash, 'hex');
    return expected.length === candidate.length && crypto.timingSafeEqual(candidate, expected);
  }
  const candidate = Buffer.from(password);
  const expected = Buffer.from(stored);
  return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
};

app.get('/api/health', asyncRoute(async (_req, res) => {
  await initDB();
  res.json({ status: 'OK', database: 'Local SQLite', offline: true });
}));

app.post('/api/portal/login', asyncRoute(async (req, res) => {
  const { panel, username, password } = req.body || {};
  const userName = clean(username);
  const pass = clean(password);

  if (panel === 'ADMIN' || panel === 'INVIGILATOR') {
    const staff = await get('SELECT username, full_name, password, role FROM su_staff WHERE upper(username)=upper(?) AND role=?', [userName, panel]);
    if (!staff || !passwordMatches(pass, staff.password)) return res.status(401).json({ error: 'Invalid credentials.' });
    if (!staff.password.startsWith('scrypt$')) await run('UPDATE su_staff SET password=? WHERE username=?', [hashPassword(pass), staff.username]);
    const token = jwt.sign({ role: panel, username: staff.username, name: staff.full_name }, secret, { expiresIn: '8h' });
    return res.json({ token, role: panel, name: staff.full_name, username: staff.username });
  }

  if (panel !== 'STUDENT') return res.status(400).json({ error: 'Invalid panel selected.' });
  const student = await get('SELECT * FROM su_students WHERE lower(full_name)=lower(?)', [userName]);
  if (!student) return res.status(404).json({ error: 'Student name not found.' });
  const valid = student.custom_password ? passwordMatches(pass, student.custom_password) : pass.toUpperCase() === student.reg_no.toUpperCase();
  if (!valid) return res.status(401).json({ error: 'Invalid password.' });
  if (student.custom_password && !student.custom_password.startsWith('scrypt$')) await run('UPDATE su_students SET custom_password=? WHERE reg_no=?', [hashPassword(pass), student.reg_no]);
  const token = jwt.sign({ role: 'STUDENT', regNo: student.reg_no, name: student.full_name }, secret, { expiresIn: '8h' });
  res.json({ token, role: 'STUDENT', regNo: student.reg_no, name: student.full_name });
}));

app.post('/api/portal/change-password', asyncRoute(async (req, res) => {
  const { panel, username, currentPassword, newPassword } = req.body || {};
  const userName = clean(username);
  if (clean(newPassword).length < 8) return res.status(400).json({ error: 'New password must be at least 8 characters.' });

  if (panel === 'ADMIN' || panel === 'INVIGILATOR') {
    const staff = await get('SELECT * FROM su_staff WHERE upper(username)=upper(?) AND role=?', [userName, panel]);
    if (!staff || !passwordMatches(clean(currentPassword), staff.password)) return res.status(401).json({ error: 'Current credentials incorrect.' });
    await run('UPDATE su_staff SET password=? WHERE username=?', [hashPassword(clean(newPassword)), staff.username]);
    return res.json({ message: 'Password updated.' });
  }

  if (panel !== 'STUDENT') return res.status(400).json({ error: 'Invalid panel selected.' });
  const student = await get('SELECT * FROM su_students WHERE lower(full_name)=lower(?)', [userName]);
  if (!student) return res.status(404).json({ error: 'Student not found.' });
  const valid = student.custom_password ? passwordMatches(clean(currentPassword), student.custom_password) : clean(currentPassword).toUpperCase() === student.reg_no.toUpperCase();
  if (!valid) return res.status(401).json({ error: 'Current password incorrect.' });
  await run('UPDATE su_students SET custom_password=? WHERE reg_no=?', [hashPassword(clean(newPassword)), student.reg_no]);
  res.json({ message: 'Password updated.' });
}));

app.post('/api/portal/forgot-password', asyncRoute(async (req, res) => {
  const { panel, username, verificationValue, newPassword } = req.body || {};
  const userName = clean(username);
  const verify = clean(verificationValue);
  if (clean(newPassword).length < 8) return res.status(400).json({ error: 'New password must be at least 8 characters.' });

  if (panel === 'ADMIN' || panel === 'INVIGILATOR') {
    const staff = await get('SELECT * FROM su_staff WHERE upper(username)=upper(?) AND role=?', [userName, panel]);
    if (!staff || !staff.security_pin || verify !== staff.security_pin) return res.status(401).json({ error: 'Recovery verification failed.' });
    await run('UPDATE su_staff SET password=? WHERE username=?', [hashPassword(clean(newPassword)), staff.username]);
    return res.json({ message: 'Password reset.' });
  }

  if (panel !== 'STUDENT') return res.status(400).json({ error: 'Invalid panel selected.' });
  const student = await get('SELECT * FROM su_students WHERE lower(full_name)=lower(?) AND (upper(reg_no)=upper(?) OR lower(email)=lower(?))', [userName, verify, verify]);
  if (!student) return res.status(401).json({ error: 'Name must match the registered Registration Number or Email.' });
  await run('UPDATE su_students SET custom_password=? WHERE reg_no=?', [hashPassword(clean(newPassword)), student.reg_no]);
  res.json({ message: 'Password reset.' });
}));

app.get('/api/admin/registry', verifyAuth(['ADMIN']), asyncRoute(async (_req, res) => {
  const [faculties, lecturers, invigilators, modules, students, papers, reports] = await Promise.all([
    all('SELECT * FROM su_faculties ORDER BY faculty_name'),
    all('SELECT * FROM su_lecturers ORDER BY lecturer_name'),
    all('SELECT username, full_name FROM su_staff WHERE role=? ORDER BY full_name', ['INVIGILATOR']),
    all('SELECT * FROM su_modules ORDER BY exam_date, exam_time'),
    all('SELECT * FROM su_students ORDER BY reg_no'),
    all('SELECT * FROM su_student_papers ORDER BY exam_date, exam_time'),
    all('SELECT * FROM su_exam_reports ORDER BY submitted_at DESC')
  ]);
  res.json({ faculties, lecturers, invigilators, modules, students, papers, reports });
}));

app.get('/api/admin/students', verifyAuth(['ADMIN']), asyncRoute(async (_req, res) => {
  res.json(await all('SELECT * FROM su_students ORDER BY full_name'));
}));

app.post('/api/admin/faculties', verifyAuth(['ADMIN']), asyncRoute(async (req, res) => {
  const name = clean(req.body?.faculty_name);
  if (!name) return res.status(400).json({ error: 'Faculty name is required.' });
  await run('INSERT INTO su_faculties (faculty_name, dean_name) VALUES (?, ?) ON CONFLICT(faculty_name) DO UPDATE SET dean_name=excluded.dean_name', [name, clean(req.body.dean_name)]);
  res.status(201).json({ message: 'Faculty saved.' });
}));

app.post('/api/admin/lecturers', verifyAuth(['ADMIN']), asyncRoute(async (req, res) => {
  const name = clean(req.body?.lecturer_name);
  const faculty = clean(req.body?.faculty_name);
  if (!name || !faculty) return res.status(400).json({ error: 'Lecturer name and faculty are required.' });
  const result = await run('INSERT INTO su_lecturers (lecturer_name, faculty_name, email) VALUES (?, ?, ?)', [name, faculty, clean(req.body.email)]);
  res.status(201).json({ message: 'Lecturer registered.', lecturer_id: result.lastInsertRowid });
}));

app.post('/api/admin/staff', verifyAuth(['ADMIN']), asyncRoute(async (req, res) => {
  const username = clean(req.body?.username).toUpperCase();
  const password = clean(req.body?.password);
  const role = clean(req.body?.role).toUpperCase();
  if (!username || !password || !['ADMIN', 'INVIGILATOR'].includes(role)) return res.status(400).json({ error: 'Username, password and valid role are required.' });
  await run('INSERT INTO su_staff (username, full_name, password, role, security_pin) VALUES (?, ?, ?, ?, ?)', [username, clean(req.body.full_name) || username, password, role, clean(req.body.security_pin)]);
  res.status(201).json({ message: 'Staff login registered.' });
}));

app.post('/api/admin/modules', verifyAuth(['ADMIN']), asyncRoute(async (req, res) => {
  const module = req.body || {};
  const required = ['faculty_name', 'module_code', 'module_name', 'exam_date', 'exam_time', 'venue'];
  if (required.some((key) => !clean(module[key]))) return res.status(400).json({ error: 'Faculty, module, date, time and venue are required.' });
  const result = await run('INSERT INTO su_modules (faculty_name, course_name, module_code, module_name, lecturer_name, invigilator_name, exam_date, exam_time, venue) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [clean(module.faculty_name), clean(module.course_name), clean(module.module_code).toUpperCase(), clean(module.module_name), clean(module.lecturer_name), clean(module.invigilator_name), dateOnly(module.exam_date), clean(module.exam_time), clean(module.venue)]);
  res.status(201).json({ message: 'Module registered.', module_id: result.lastInsertRowid });
}));

app.put('/api/admin/modules/:id', verifyAuth(['ADMIN']), asyncRoute(async (req, res) => {
  const module = req.body || {};
  await run('UPDATE su_modules SET faculty_name=?, course_name=?, module_code=?, module_name=?, lecturer_name=?, invigilator_name=?, exam_date=?, exam_time=?, venue=? WHERE module_id=?', [clean(module.faculty_name), clean(module.course_name), clean(module.module_code).toUpperCase(), clean(module.module_name), clean(module.lecturer_name), clean(module.invigilator_name), dateOnly(module.exam_date), clean(module.exam_time), clean(module.venue), Number(req.params.id)]);
  res.json({ message: 'Module updated.' });
}));

app.delete('/api/admin/modules/:id', verifyAuth(['ADMIN']), asyncRoute(async (req, res) => {
  await run('DELETE FROM su_modules WHERE module_id=?', [Number(req.params.id)]);
  res.json({ message: 'Module removed.' });
}));

app.post('/api/admin/upload-photo', verifyAuth(['ADMIN']), upload.single('photo'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Choose a JPEG, PNG or WebP photo under 5 MB.' });
  res.status(201).json({ photoUrl: `/uploads/${req.file.filename}` });
});

app.post('/api/admin/students', verifyAuth(['ADMIN']), asyncRoute(async (req, res) => {
  const student = req.body || {};
  const regNo = clean(student.reg_no).toUpperCase();
  const fullName = clean(student.full_name).toUpperCase();
  const totalFees = Number(student.total_fees || 1850000);
  const amountPaid = Number(student.amount_paid || 0);
  const hasHold = student.has_hold ? 1 : 0;
  const cleared = amountPaid >= totalFees ? 1 : 0;
  if (!regNo || !fullName || !Number.isFinite(totalFees) || !Number.isFinite(amountPaid)) return res.status(400).json({ error: 'Valid registration number, name and fees are required.' });

  await transaction(async ({ run: txRun, get: txGet }) => {
    await txRun('INSERT INTO su_students (reg_no, full_name, email, faculty_name, programme, fees_cleared, course_registered, has_hold, permit_status, total_fees, amount_paid, photo_url) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [regNo, fullName, clean(student.email), clean(student.faculty_name), clean(student.programme), cleared, 1, hasHold, hasHold ? 0 : cleared, totalFees, amountPaid, clean(student.photo_url)]);
    for (const moduleId of Array.isArray(student.selectedModuleIds) ? student.selectedModuleIds : []) {
      const module = await txGet('SELECT * FROM su_modules WHERE module_id=?', [Number(moduleId)]);
      if (!module) continue;
      await txRun('INSERT INTO su_student_papers (reg_no, faculty_name, course_name, module_code, module_name, lecturer_name, invigilator_name, exam_date, exam_time, venue) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [regNo, module.faculty_name, module.course_name, module.module_code, module.module_name, module.lecturer_name, module.invigilator_name, module.exam_date, module.exam_time, module.venue]);
    }
  });
  res.status(201).json({ message: 'Student registered and papers assigned.' });
}));

app.put('/api/admin/students/:regNo', verifyAuth(['ADMIN']), asyncRoute(async (req, res) => {
  const student = req.body || {};
  const regNo = decodeURIComponent(req.params.regNo);
  const totalFees = Number(student.total_fees || 0);
  const amountPaid = Number(student.amount_paid || 0);
  await run('UPDATE su_students SET full_name=?, email=?, faculty_name=?, programme=?, total_fees=?, amount_paid=?, fees_cleared=?, course_registered=?, has_hold=?, photo_url=? WHERE reg_no=?', [clean(student.full_name).toUpperCase(), clean(student.email), clean(student.faculty_name), clean(student.programme), totalFees, amountPaid, amountPaid >= totalFees ? 1 : 0, student.course_registered ? 1 : 0, student.has_hold ? 1 : 0, clean(student.photo_url), regNo]);
  res.json({ message: 'Student updated.' });
}));

app.put('/api/admin/students/:regNo/action', verifyAuth(['ADMIN']), asyncRoute(async (req, res) => {
  const regNo = decodeURIComponent(req.params.regNo);
  const { action, amount_paid: amountPaidInput } = req.body || {};
  const student = await get('SELECT * FROM su_students WHERE reg_no=?', [regNo]);
  if (!student) return res.status(404).json({ error: 'Student not found.' });
  if (action === 'SUSPEND') await run('UPDATE su_students SET has_hold=1, permit_status=0 WHERE reg_no=?', [regNo]);
  else if (action === 'OVERRIDE') await run('UPDATE su_students SET has_hold=0, permit_status=2 WHERE reg_no=?', [regNo]);
  else if (action === 'PAY') {
    const amountPaid = Number(amountPaidInput);
    if (!Number.isFinite(amountPaid) || amountPaid < 0) return res.status(400).json({ error: 'Amount paid must be a non-negative number.' });
    const cleared = amountPaid >= Number(student.total_fees) ? 1 : 0;
    await run('UPDATE su_students SET amount_paid=?, fees_cleared=?, permit_status=? WHERE reg_no=?', [amountPaid, cleared, cleared && !student.has_hold ? 1 : 0, regNo]);
  } else return res.status(400).json({ error: 'Unsupported student action.' });
  res.json({ message: 'Permit status updated.' });
}));

app.post('/api/admin/permits/:regNo/papers', verifyAuth(['ADMIN']), asyncRoute(async (req, res) => {
  const paper = req.body || {};
  const regNo = decodeURIComponent(req.params.regNo);
  const student = await get('SELECT reg_no, faculty_name, programme FROM su_students WHERE reg_no=?', [regNo]);
  if (!student) return res.status(404).json({ error: 'Student not found.' });
  const result = await run('INSERT INTO su_student_papers (reg_no, faculty_name, course_name, module_code, module_name, lecturer_name, invigilator_name, exam_date, exam_time, venue) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [regNo, clean(paper.faculty_name) || student.faculty_name, clean(paper.course_name) || student.programme, clean(paper.module_code).toUpperCase(), clean(paper.module_name), clean(paper.lecturer_name), clean(paper.invigilator_name), dateOnly(paper.exam_date), clean(paper.exam_time), clean(paper.venue)]);
  res.status(201).json({ message: 'Paper assigned.', id: result.lastInsertRowid });
}));

app.put('/api/admin/permits/papers/:id', verifyAuth(['ADMIN']), asyncRoute(async (req, res) => {
  const paper = req.body || {};
  await run('UPDATE su_student_papers SET faculty_name=?, course_name=?, module_code=?, module_name=?, lecturer_name=?, invigilator_name=?, exam_date=?, exam_time=?, venue=? WHERE id=?', [clean(paper.faculty_name), clean(paper.course_name), clean(paper.module_code).toUpperCase(), clean(paper.module_name), clean(paper.lecturer_name), clean(paper.invigilator_name), dateOnly(paper.exam_date), clean(paper.exam_time), clean(paper.venue), Number(req.params.id)]);
  res.json({ message: 'Permit paper updated.' });
}));

app.delete('/api/admin/permits/papers/:id', verifyAuth(['ADMIN']), asyncRoute(async (req, res) => {
  await run('DELETE FROM su_student_papers WHERE id=?', [Number(req.params.id)]);
  res.json({ message: 'Paper removed.' });
}));

app.get('/api/student/:regNo', verifyAuth(['STUDENT', 'ADMIN']), asyncRoute(async (req, res) => {
  const regNo = decodeURIComponent(req.params.regNo);
  if (req.user.role === 'STUDENT' && req.user.regNo !== regNo) return res.status(403).json({ error: 'Access denied.' });
  const student = await get('SELECT * FROM su_students WHERE upper(reg_no)=upper(?)', [regNo]);
  if (!student) return res.status(404).json({ error: 'Student not found.' });
  const papers = await all('SELECT * FROM su_student_papers WHERE upper(reg_no)=upper(?) ORDER BY exam_date, exam_time', [regNo]);
  res.json({ student, papers, courses: papers });
}));

app.post('/api/invigilator/verify', verifyAuth(['INVIGILATOR', 'ADMIN']), asyncRoute(async (req, res) => {
  const qr = clean(req.body?.qrToken).toUpperCase();
  const venue = clean(req.body?.venue || 'MAIN HALL').toUpperCase();
  if (!qr) return res.status(400).json({ valid: false, message: 'Enter a student registration number.' });
  const student = await get('SELECT * FROM su_students WHERE upper(reg_no)=?', [qr]);
  if (!student) {
    await run('INSERT INTO su_audit_logs (reg_no, qr_token, result, venue, synced) VALUES (?, ?, ?, ?, 1)', ['UNKNOWN', qr, 'DENIED', venue]);
    return res.status(404).json({ valid: false, message: 'Invalid QR token or registration number.' });
  }
  const papers = await all('SELECT * FROM su_student_papers WHERE reg_no=? ORDER BY exam_date, exam_time', [student.reg_no]);
  if (student.permit_status === 0 || !student.fees_cleared || !student.course_registered || student.has_hold) {
    await run('INSERT INTO su_audit_logs (reg_no, qr_token, result, venue, synced) VALUES (?, ?, ?, ?, 1)', [student.reg_no, qr, 'DENIED', venue]);
    return res.status(403).json({ valid: false, message: 'Permit suspended or student not cleared.', student, papers });
  }
  if (student.attended_exam) {
    await run('INSERT INTO su_audit_logs (reg_no, qr_token, result, venue, synced) VALUES (?, ?, ?, ?, 1)', [student.reg_no, qr, 'ALREADY USED', venue]);
    return res.status(409).json({ valid: false, duplicate: true, message: 'Permit already used for this session.', student, papers });
  }
  await transaction(async ({ run: txRun }) => {
    await txRun('UPDATE su_students SET attended_exam=1 WHERE reg_no=?', [student.reg_no]);
    await txRun('INSERT INTO su_audit_logs (reg_no, qr_token, result, venue, synced) VALUES (?, ?, ?, ?, 1)', [student.reg_no, qr, 'APPROVED', venue]);
  });
  res.json({ valid: true, message: 'VERIFIED: Student may sit the examination.', student, papers });
}));

app.post('/api/invigilator/reports', verifyAuth(['INVIGILATOR', 'ADMIN']), asyncRoute(async (req, res) => {
  const report = req.body || {};
  if (!clean(report.venue) || !clean(report.exam_date)) return res.status(400).json({ error: 'Exam date and venue are required.' });
  const result = await run('INSERT INTO su_exam_reports (invigilator_name, faculty_name, module_code, module_name, venue, exam_date, present_count, absent_count, malpractice_notes, general_remarks, synced) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)', [clean(report.invigilator_name || req.user.name), clean(report.faculty_name), clean(report.module_code), clean(report.module_name), clean(report.venue), dateOnly(report.exam_date), Math.max(0, Number(report.present_count) || 0), Math.max(0, Number(report.absent_count) || 0), clean(report.malpractice_notes), clean(report.general_remarks)]);
  res.status(201).json({ message: 'Exam report saved on this device.', report_id: result.lastInsertRowid });
}));

app.get('/api/admin/reports', verifyAuth(['ADMIN']), asyncRoute(async (_req, res) => {
  res.json(await all('SELECT * FROM su_exam_reports ORDER BY submitted_at DESC'));
}));

app.get('/api/reports/summary', verifyAuth(['INVIGILATOR', 'ADMIN']), asyncRoute(async (_req, res) => {
  const [[total], [eligible], [overrides], [suspended], logs] = await Promise.all([
    all('SELECT COUNT(*) AS total FROM su_students'),
    all('SELECT COUNT(*) AS eligible FROM su_students WHERE permit_status IN (1, 2)'),
    all('SELECT COUNT(*) AS overrides FROM su_students WHERE permit_status=2'),
    all('SELECT COUNT(*) AS suspended FROM su_students WHERE permit_status=0'),
    all('SELECT * FROM su_audit_logs ORDER BY scan_time DESC LIMIT 100')
  ]);
  res.json({ totalStudents: total.total, eligible: eligible.eligible, overrides: overrides.overrides, suspended: suspended.suspended, logs });
}));

app.post('/api/invigilator/reset-session', verifyAuth(['INVIGILATOR', 'ADMIN']), asyncRoute(async (_req, res) => {
  await run('UPDATE su_students SET attended_exam=0');
  res.json({ message: 'New exam session started.' });
}));

app.use((err, _req, res, _next) => {
  console.error('API error:', err.message);
  if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'Photo must be 5 MB or smaller.' });
  res.status(500).json({ error: 'The local service encountered an error.' });
});

let server;
async function startServer() {
  await initDB();
  server = app.listen(port, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  console.log(`Seeta Permit local API listening on http://127.0.0.1:${server.address().port}`);
  return server;
}

if (require.main === module) startServer().catch((error) => {
  console.error('Unable to start local database service:', error.message);
  process.exitCode = 1;
});

module.exports = { app, startServer };
