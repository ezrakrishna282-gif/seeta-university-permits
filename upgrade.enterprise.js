const fs = require('fs');
const path = require('path');

// Ensure directories exist
['database', 'backend', 'backend/uploads', 'frontend/src/components', 'frontend/public', 'build'].forEach((dir) => {
  const fullPath = path.join(__dirname, dir);
  if (!fs.existsSync(fullPath)) fs.mkdirSync(fullPath, { recursive: true });
});

// 1. COMPLETE ENTERPRISE DATABASE SCHEMA (XAMPP MySQL)
const schemaSql = `CREATE DATABASE IF NOT EXISTS seeta_permits;
USE seeta_permits;

CREATE TABLE IF NOT EXISTS faculties (
    faculty_id INT AUTO_INCREMENT PRIMARY KEY,
    faculty_name VARCHAR(150) UNIQUE NOT NULL,
    dean_name VARCHAR(150) DEFAULT ''
);

CREATE TABLE IF NOT EXISTS users (
    user_id VARCHAR(50) PRIMARY KEY,
    full_name VARCHAR(150) NOT NULL,
    password_hash TEXT NOT NULL,
    role ENUM('STUDENT', 'INVIGILATOR', 'ADMIN') NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS students (
    student_id VARCHAR(50) PRIMARY KEY,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL,
    department VARCHAR(100) NOT NULL,
    faculty VARCHAR(150) DEFAULT 'Faculty of Engineering and Technology',
    program VARCHAR(150) DEFAULT 'Bachelor of Science in Software Engineering',
    trimester VARCHAR(100) DEFAULT 'Trimester 1 (2026)',
    photo_url TEXT,
    fees_cleared BOOLEAN DEFAULT FALSE,
    registration_complete BOOLEAN DEFAULT TRUE,
    academic_hold BOOLEAN DEFAULT FALSE,
    FOREIGN KEY (student_id) REFERENCES users(user_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS exam_sessions (
    exam_id INT AUTO_INCREMENT PRIMARY KEY,
    faculty VARCHAR(150) DEFAULT 'Faculty of Engineering and Technology',
    trimester VARCHAR(100) DEFAULT 'Trimester 1 (2026)',
    course_code VARCHAR(20) NOT NULL,
    course_name VARCHAR(150) NOT NULL,
    lecturer_name VARCHAR(150) DEFAULT '',
    exam_date DATE NOT NULL,
    exam_time TIME NOT NULL,
    venue VARCHAR(100) NOT NULL
);

CREATE TABLE IF NOT EXISTS examination_permits (
    permit_id VARCHAR(100) PRIMARY KEY,
    student_id VARCHAR(50),
    issue_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expiry_date DATETIME NOT NULL,
    is_valid BOOLEAN DEFAULT TRUE,
    qr_signature TEXT NOT NULL,
    FOREIGN KEY (student_id) REFERENCES students(student_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS scan_logs (
    log_id INT AUTO_INCREMENT PRIMARY KEY,
    permit_id VARCHAR(100),
    invigilator_id VARCHAR(50),
    exam_id INT,
    scan_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    verification_status VARCHAR(30) NOT NULL,
    FOREIGN KEY (permit_id) REFERENCES examination_permits(permit_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS attendance_reports (
    report_id INT AUTO_INCREMENT PRIMARY KEY,
    invigilator_id VARCHAR(50),
    invigilator_name VARCHAR(150),
    course_code VARCHAR(30),
    venue VARCHAR(100),
    present_count INT DEFAULT 0,
    absent_count INT DEFAULT 0,
    incidents TEXT,
    submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Seed Default Faculty, Invigilator & Cleared Sample Student
INSERT IGNORE INTO faculties (faculty_name, dean_name) VALUES
('Faculty of Engineering and Technology', 'Dr. Ssekandi Robert'),
('Faculty of Business and Management', 'CPA Nakato Grace');

INSERT IGNORE INTO users (user_id, full_name, password_hash, role) VALUES
('INV-001', 'Dr. Sarah Namukasa', 'invigilator@SU', 'INVIGILATOR'),
('25/08/BSE/U/0022', 'Justine Nabukeera', 'default123', 'STUDENT');

INSERT IGNORE INTO students (student_id, first_name, last_name, email, department, faculty, program, trimester, photo_url, fees_cleared, registration_complete, academic_hold) VALUES
('25/08/BSE/U/0022', 'Justine', 'Nabukeera', 'justine@seeta.ac.ug', 'Software Engineering', 'Faculty of Engineering and Technology', 'BSc. Software Engineering', 'Trimester 1 (2026)', '', TRUE, TRUE, FALSE);

INSERT IGNORE INTO exam_sessions (faculty, trimester, course_code, course_name, lecturer_name, exam_date, exam_time, venue) VALUES
('Faculty of Engineering and Technology', 'Trimester 1 (2026)', 'BSE2101', 'Software Engineering Principles', 'Eng. Namukasa Sarah', '2026-12-05', '09:00:00', 'Seeta Main Auditorium'),
('Faculty of Engineering and Technology', 'Trimester 1 (2026)', 'BSE2102', 'Database Management Systems', 'Mr. Mukasa David', '2026-12-07', '14:00:00', 'ICT Lab 1');
`;

// 2. BACKEND PACKAGE.JSON
const backendPkg = {
  name: 'seeta-permit-backend',
  version: '2.0.0',
  main: 'server.js',
  scripts: { start: 'node server.js' },
  dependencies: {
    bcryptjs: '^2.4.3',
    cors: '^2.8.5',
    dotenv: '^16.4.5',
    express: '^4.19.2',
    jsonwebtoken: '^9.0.2',
    multer: '^1.4.5-lts.1',
    mysql2: '^3.9.7'
  }
};

// 3. COMPLETE ENTERPRISE BACKEND SERVER
const backendServer = `require('dotenv').config();
const express = require('express');
const jwt = require('jsonwebtoken');
const mysql = require('mysql2/promise');
const cors = require('cors');
const multer = require('multer');
const path = require('path');

const app = express();
app.use(express.json({ limit: '15mb' }));
app.use(cors());

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, path.join(__dirname, 'uploads')),
  filename: (req, file, cb) => cb(null, 'student-' + Date.now() + path.extname(file.originalname))
});
const upload = multer({ storage });
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'seeta_permits',
  waitForConnections: true,
  connectionLimit: 10
});

const QR_SECRET_KEY = process.env.QR_SECRET_KEY || 'seeta_uni_super_secret_2026';

const verifyAuth = (roles = []) => (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) return res.status(401).json({ error: 'Unauthorized: Missing token.' });
  const token = authHeader.split(' ');
  try {
    const decoded = jwt.verify(token, QR_SECRET_KEY);
    if (roles.length && !roles.includes(decoded.role)) {
      return res.status(403).json({ error: 'Forbidden: Insufficient privileges.' });
    }
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Session expired. Please log in again.' });
  }
};

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'OK', database: 'Connected to XAMPP MySQL' });
  } catch (err) {
    res.status(500).json({ status: 'ERROR', message: err.message });
  }
});

// 1. AUTHENTICATION
app.post('/api/auth/login', async (req, res) => {
  const { role, fullName, regNo, loginName, password } = req.body;
  try {
    if (role === 'ADMIN') {
      if (loginName?.trim() === 'ADMIN' && password === 'admin@SU') {
        const token = jwt.sign({ role: 'ADMIN', name: 'Academic Registrar (Admin)' }, QR_SECRET_KEY, { expiresIn: '8h' });
        return res.json({ token, role: 'ADMIN', name: 'Academic Registrar (Admin)' });
      }
      return res.status(401).json({ error: 'Invalid Admin credentials.' });
    }

    if (role === 'INVIGILATOR') {
      const cleanLogin = loginName?.trim();
      if (cleanLogin === 'INVIGILATOR' && password === 'invigilator@SU') {
        const token = jwt.sign({ role: 'INVIGILATOR', id: 'INVIGILATOR', name: 'Chief Exam Invigilator' }, QR_SECRET_KEY, { expiresIn: '8h' });
        return res.json({ token, role: 'INVIGILATOR', id: 'INVIGILATOR', name: 'Chief Exam Invigilator' });
      }
      const [rows] = await pool.query('SELECT * FROM users WHERE user_id = ? AND password_hash = ? AND role = "INVIGILATOR"', [cleanLogin, password]);
      if (rows.length > 0) {
        const inv = rows[0];
        const token = jwt.sign({ role: 'INVIGILATOR', id: inv.user_id, name: inv.full_name }, QR_SECRET_KEY, { expiresIn: '8h' });
        return res.json({ token, role: 'INVIGILATOR', id: inv.user_id, name: inv.full_name });
      }
      return res.status(401).json({ error: 'Invalid Invigilator ID or password.' });
    }

    if (role === 'STUDENT') {
      if (!fullName || !regNo) return res.status(400).json({ error: 'Enter Full Name and Registration Number.' });
      const [rows] = await pool.query('SELECT * FROM students WHERE student_id = ?', [regNo.trim()]);
      if (rows.length === 0) return res.status(404).json({ error: 'Student not registered. Contact Admin.' });

      const s = rows[0];
      const inputName = fullName.toLowerCase().replace(/\\s+/g, ' ').trim();
      const name1 = (s.first_name + ' ' + s.last_name).toLowerCase().trim();
      const name2 = (s.last_name + ' ' + s.first_name).toLowerCase().trim();
      if (inputName !== name1 && inputName !== name2) return res.status(401).json({ error: 'Full Name does not match Registration Number.' });
      const studentName = s.first_name + ' ' + s.last_name;
      const token = jwt.sign({ role: 'STUDENT', studentId: s.student_id, name: studentName }, QR_SECRET_KEY, { expiresIn: '4h' });
      return res.json({ token, role: 'STUDENT', studentId: s.student_id, name: studentName });
    }
    return res.status(400).json({ error: 'Select a valid role.' });
  } catch (err) { return res.status(500).json({ error: err.message }); }
});

app.post('/api/admin/upload-photo', verifyAuth(['ADMIN']), upload.single('photo'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No photo selected.' });
  res.json({ photoUrl: 'http://localhost:5000/uploads/' + req.file.filename });
});

app.get('/api/admin/faculties', verifyAuth(['ADMIN']), async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM faculties ORDER BY faculty_name ASC');
  res.json(rows);
});
app.post('/api/admin/faculties', verifyAuth(['ADMIN']), async (req, res) => {
  const { faculty_name, dean_name } = req.body || {};
  if (!faculty_name?.trim()) return res.status(400).json({ error: 'Faculty name is required.' });
  await pool.query('INSERT INTO faculties (faculty_name, dean_name) VALUES (?, ?)', [faculty_name.trim(), dean_name?.trim() || '']);
  res.status(201).json({ message: 'Faculty registered successfully.' });
});

app.get('/api/admin/students', verifyAuth(['ADMIN']), async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM students ORDER BY first_name, last_name');
  res.json(rows);
});
app.post('/api/admin/students/single', verifyAuth(['ADMIN']), async (req, res) => {
  const s = req.body || {};
  if (!s.student_id || !s.first_name || !s.last_name) return res.status(400).json({ error: 'Student ID and name are required.' });
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.query('INSERT IGNORE INTO users (user_id, full_name, password_hash, role) VALUES (?, ?, ?, ?)', [s.student_id.trim(), s.first_name + ' ' + s.last_name, 'default123', 'STUDENT']);
    await connection.query(
      'INSERT INTO students (student_id, first_name, last_name, email, department, faculty, program, trimester, photo_url, fees_cleared, registration_complete, academic_hold) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE, FALSE) ON DUPLICATE KEY UPDATE first_name=VALUES(first_name), last_name=VALUES(last_name), email=VALUES(email), department=VALUES(department), faculty=VALUES(faculty), program=VALUES(program), trimester=VALUES(trimester), photo_url=VALUES(photo_url), fees_cleared=VALUES(fees_cleared)',
      [s.student_id.trim(), s.first_name.trim(), s.last_name.trim(), s.email?.trim() || '', s.program?.trim() || s.department?.trim() || '', s.faculty?.trim() || '', s.program?.trim() || '', s.trimester?.trim() || 'Trimester 1 (2026)', s.photo_url?.trim() || '', Boolean(s.fees_cleared)]
    );
    await connection.commit();
    res.status(201).json({ message: 'Student registered successfully.' });
  } catch (err) { await connection.rollback(); res.status(400).json({ error: err.message }); }
  finally { connection.release(); }
});

app.post('/api/admin/students/bulk', verifyAuth(['ADMIN']), async (req, res) => {
  const students = req.body?.students;
  if (!Array.isArray(students)) return res.status(400).json({ error: 'An array of students is required.' });
  let processed = 0;
  for (const s of students) {
    if (!s.student_id || !s.first_name) continue;
    const faculty = s.faculty?.trim() || 'Faculty of Engineering and Technology';
    const program = s.program?.trim() || s.department?.trim() || 'Bachelor of Science in Software Engineering';
    const trimester = s.trimester?.trim() || 'Trimester 1 (2026)';
    await pool.query('INSERT IGNORE INTO faculties (faculty_name) VALUES (?)', [faculty]);
    await pool.query('INSERT IGNORE INTO users (user_id, full_name, password_hash, role) VALUES (?, ?, ?, ?)', [s.student_id.trim(), (s.first_name + ' ' + (s.last_name || '')).trim(), 'default123', 'STUDENT']);
    await pool.query(
      'INSERT INTO students (student_id, first_name, last_name, email, department, faculty, program, trimester, photo_url, fees_cleared, registration_complete, academic_hold) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE first_name=VALUES(first_name), last_name=VALUES(last_name), email=VALUES(email), department=VALUES(department), faculty=VALUES(faculty), program=VALUES(program), trimester=VALUES(trimester), photo_url=VALUES(photo_url), fees_cleared=VALUES(fees_cleared), registration_complete=VALUES(registration_complete), academic_hold=VALUES(academic_hold)',
      [s.student_id.trim(), s.first_name.trim(), s.last_name?.trim() || '', s.email?.trim() || '', program, faculty, program, trimester, s.photo_url?.trim() || '', Boolean(s.fees_cleared), Boolean(s.registration_complete), Boolean(s.academic_hold)]
    );
    processed++;
  }
  res.json({ message: 'Successfully processed ' + processed + ' students.' });
});

app.get('/api/admin/exams', verifyAuth(['ADMIN']), async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM exam_sessions ORDER BY exam_date, exam_time');
  res.json(rows);
});
app.post('/api/admin/exams/single', verifyAuth(['ADMIN']), async (req, res) => {
  const e = req.body || {};
  if (!e.faculty || !e.trimester || !e.module_code || !e.module_name || !e.exam_date || !e.exam_time || !e.venue) return res.status(400).json({ error: 'All examination fields are required.' });
  await pool.query('INSERT INTO exam_sessions (faculty, trimester, course_code, course_name, lecturer_name, exam_date, exam_time, venue) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [e.faculty.trim(), e.trimester.trim(), e.module_code.trim(), e.module_name.trim(), e.lecturer_name?.trim() || '', e.exam_date, e.exam_time, e.venue.trim()]);
  res.status(201).json({ message: 'Examination registered successfully.' });
});

app.patch('/api/admin/students/:id/status', verifyAuth(['ADMIN']), async (req, res) => {
  const { fees_cleared, registration_complete, academic_hold } = req.body || {};
  await pool.query('UPDATE students SET fees_cleared = COALESCE(?, fees_cleared), registration_complete = COALESCE(?, registration_complete), academic_hold = COALESCE(?, academic_hold) WHERE student_id = ?', [fees_cleared, registration_complete, academic_hold, req.params.id]);
  await pool.query('UPDATE examination_permits SET is_valid = FALSE WHERE student_id = ? AND (? = FALSE OR ? = FALSE OR ? = TRUE)', [req.params.id, fees_cleared, registration_complete, academic_hold]);
  res.json({ message: 'Clearance status updated.' });
});

app.post('/api/admin/permits/generate-all', verifyAuth(['ADMIN']), async (req, res) => {
  const [students] = await pool.query('SELECT * FROM students WHERE fees_cleared = TRUE AND registration_complete = TRUE AND academic_hold = FALSE');
  let generated = 0;
  for (const s of students) {
    const [existing] = await pool.query('SELECT permit_id FROM examination_permits WHERE student_id = ? AND is_valid = TRUE AND expiry_date > NOW()', [s.student_id]);
    if (existing.length) continue;
    const permitId = 'PRM-' + Date.now() + '-' + s.student_id.split('/').join('-');
    const expiryDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    const qrPayload = jwt.sign({ permitId, studentId: s.student_id }, QR_SECRET_KEY, { expiresIn: '30d' });
    await pool.query('INSERT INTO examination_permits (permit_id, student_id, expiry_date, is_valid, qr_signature) VALUES (?, ?, ?, TRUE, ?)', [permitId, s.student_id, expiryDate, qrPayload]);
    generated++;
  }
  res.json({ message: 'Generated ' + generated + ' examination permits.' });
});

app.get('/api/permits/student/:id', verifyAuth(['STUDENT', 'ADMIN']), async (req, res) => {
  if (req.user.role === 'STUDENT' && req.user.studentId !== req.params.id) return res.status(403).json({ error: 'Access denied.' });
  const [students] = await pool.query('SELECT * FROM students WHERE student_id = ?', [req.params.id]);
  if (!students.length) return res.status(404).json({ error: 'Student not found.' });
  const [permits] = await pool.query('SELECT * FROM examination_permits WHERE student_id = ? AND is_valid = TRUE AND expiry_date > NOW() ORDER BY issue_date DESC LIMIT 1', [req.params.id]);
  const [exams] = await pool.query('SELECT * FROM exam_sessions WHERE faculty = ? AND trimester = ? ORDER BY exam_date, exam_time', [students[0].faculty, students[0].trimester]);
  if (!permits.length) return res.status(404).json({ error: 'No active permit has been generated.' });
  res.json({ permit: permits[0], student: students[0], exams });
});

app.post('/api/permits/verify', verifyAuth(['INVIGILATOR', 'ADMIN']), async (req, res) => {
  const { qrToken, examId } = req.body || {};
  try {
    const decoded = jwt.verify(qrToken, QR_SECRET_KEY);
    const [rows] = await pool.query('SELECT p.*, s.first_name, s.last_name, s.department, s.photo_url, s.fees_cleared, s.registration_complete, s.academic_hold FROM examination_permits p JOIN students s ON s.student_id = p.student_id WHERE p.permit_id = ? LIMIT 1', [decoded.permitId]);
    const permit = rows[0];
    const valid = permit && permit.is_valid && new Date(permit.expiry_date) > new Date() && permit.fees_cleared && permit.registration_complete && !permit.academic_hold;
    await pool.query('INSERT INTO scan_logs (permit_id, invigilator_id, exam_id, verification_status) VALUES (?, ?, ?, ?)', [decoded.permitId, req.user.id || req.user.name, examId || null, valid ? 'VALID' : 'INVALID']);
    if (!permit) return res.status(404).json({ valid: false, message: 'Permit not found.' });
    if (!valid) return res.status(403).json({ valid: false, message: 'Permit expired, revoked, or student no longer cleared.' });
    res.json({ valid: true, student: { id: permit.student_id, name: permit.first_name + ' ' + permit.last_name, department: permit.department, photoUrl: permit.photo_url } });
  } catch { res.status(400).json({ valid: false, message: 'Invalid or forged QR code.' }); }
});

app.post('/api/admin/permits/:id/revoke', verifyAuth(['ADMIN']), async (req, res) => {
  await pool.query('UPDATE examination_permits SET is_valid = FALSE WHERE permit_id = ?', [req.params.id]);
  res.json({ message: 'Permit revoked successfully.' });
});

app.post('/api/admin/attendance', verifyAuth(['INVIGILATOR', 'ADMIN']), async (req, res) => {
  const r = req.body || {};
  await pool.query('INSERT INTO attendance_reports (invigilator_id, invigilator_name, course_code, venue, present_count, absent_count, incidents) VALUES (?, ?, ?, ?, ?, ?, ?)', [req.user.id || req.user.name, req.user.name || '', r.course_code || '', r.venue || '', Number(r.present_count || 0), Number(r.absent_count || 0), r.incidents || '']);
  res.status(201).json({ message: 'Attendance report submitted.' });
});

const PORT = Number(process.env.PORT || 5000);
app.listen(PORT, '0.0.0.0', () => console.log('Seeta Permit Enterprise API listening on http://localhost:' + PORT));
`;

const envContent = `PORT=5000
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=seeta_permits
QR_SECRET_KEY=seeta_uni_super_secret_2026
`;

fs.writeFileSync(path.join(__dirname, 'database', 'schema.sql'), schemaSql, 'utf8');
fs.writeFileSync(path.join(__dirname, 'backend', '.env'), envContent, 'utf8');
fs.writeFileSync(path.join(__dirname, 'backend', 'package.json'), JSON.stringify(backendPkg, null, 2), 'utf8');
fs.writeFileSync(path.join(__dirname, 'backend', 'server.js'), backendServer, 'utf8');

console.log('✅ Enterprise database schema created at database/schema.sql');
console.log('✅ Enterprise backend environment and package created');
console.log('✅ Enterprise API server created at backend/server.js');
console.log('Next: import database/schema.sql in phpMyAdmin, then run cd backend && npm install && npm start');
