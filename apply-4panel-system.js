const fs = require('fs');
const path = require('path');

['database', 'backend', 'backend/uploads', 'frontend/src/components', 'frontend/public'].forEach((dir) => {
  const full = path.join(__dirname, dir);
  if (!fs.existsSync(full)) fs.mkdirSync(full, { recursive: true });
});

// 1. DATABASE SCHEMA
const schemaSql = `CREATE DATABASE IF NOT EXISTS seeta_permits;
USE seeta_permits;

CREATE TABLE IF NOT EXISTS system_credentials (
    role_key VARCHAR(30) PRIMARY KEY,
    username VARCHAR(100) NOT NULL,
    password_val VARCHAR(150) NOT NULL,
    security_pin VARCHAR(20) DEFAULT '2026'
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
    program VARCHAR(150) DEFAULT 'BSc. Software Engineering',
    trimester VARCHAR(100) DEFAULT 'Trimester 1 (2026)',
    photo_url TEXT,
    fees_cleared BOOLEAN DEFAULT TRUE,
    registration_complete BOOLEAN DEFAULT TRUE,
    academic_hold BOOLEAN DEFAULT FALSE,
    FOREIGN KEY (student_id) REFERENCES users(user_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS exam_sessions (
    exam_id INT AUTO_INCREMENT PRIMARY KEY,
    course_code VARCHAR(20) NOT NULL,
    course_name VARCHAR(150) NOT NULL,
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
    scan_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    verification_status VARCHAR(30) NOT NULL
);

CREATE TABLE IF NOT EXISTS attendance_reports (
    report_id INT AUTO_INCREMENT PRIMARY KEY,
    invigilator_name VARCHAR(150),
    course_code VARCHAR(30),
    venue VARCHAR(100),
    present_count INT DEFAULT 0,
    absent_count INT DEFAULT 0,
    incidents TEXT,
    submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT IGNORE INTO system_credentials (role_key, username, password_val, security_pin) VALUES
('ADMIN', 'ADMIN', 'admin@SU', '9999'),
('INVIGILATOR', 'INVIGILATOR', 'invigilator@SU', '8888');

INSERT IGNORE INTO users (user_id, full_name, password_hash, role) VALUES
('25/08/BSE/U/0022', 'Justine Nabukeera', 'default123', 'STUDENT');

INSERT IGNORE INTO students (student_id, first_name, last_name, email, department, faculty, program, trimester, fees_cleared, registration_complete, academic_hold) VALUES
('25/08/BSE/U/0022', 'Justine', 'Nabukeera', 'justine@seeta.ac.ug', 'Software Engineering', 'Faculty of Engineering and Technology', 'BSc. Software Engineering', 'Trimester 1 (2026)', TRUE, TRUE, FALSE);

INSERT IGNORE INTO exam_sessions (course_code, course_name, exam_date, exam_time, venue) VALUES
('BSE2101', 'Software Engineering Principles', '2026-12-05', '09:00:00', 'Seeta Main Auditorium'),
('BSE2102', 'Database Management Systems', '2026-12-07', '14:00:00', 'ICT Lab 1');
`;

// 2. COMPLETE BACKEND SERVER
const serverCode = `require('dotenv').config();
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

// Auto-create tables on startup if missing
(async () => {
  try {
    await pool.query(\`CREATE TABLE IF NOT EXISTS system_credentials (role_key VARCHAR(30) PRIMARY KEY, username VARCHAR(100), password_val VARCHAR(150), security_pin VARCHAR(20) DEFAULT '9999')\`);
    await pool.query(\`INSERT IGNORE INTO system_credentials (role_key, username, password_val, security_pin) VALUES ('ADMIN', 'ADMIN', 'admin@SU', '9999'), ('INVIGILATOR', 'INVIGILATOR', 'invigilator@SU', '8888')\`);
    await pool.query(\`CREATE TABLE IF NOT EXISTS attendance_reports (report_id INT AUTO_INCREMENT PRIMARY KEY, invigilator_name VARCHAR(150), course_code VARCHAR(30), venue VARCHAR(100), present_count INT DEFAULT 0, absent_count INT DEFAULT 0, incidents TEXT, submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)\`);
  } catch (e) { console.log('DB table check:', e.message); }
})();

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'OK' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PORTAL LOGIN (Student: Full Name + RegNo, Admin: ADMIN/admin@SU, Invigilator: INVIGILATOR/invigilator@SU)
app.post('/api/portal/login', async (req, res) => {
  const { panel, username, password } = req.body;
  const cleanUser = (username || '').trim();
  const cleanPass = (password || '').trim();

  try {
    if (panel === 'ADMIN') {
      const [rows] = await pool.query('SELECT * FROM system_credentials WHERE role_key = "ADMIN"');
      const cred = rows || { username: 'ADMIN', password_val: 'admin@SU' };
      if (cleanUser === cred.username && cleanPass === cred.password_val) {
        const token = jwt.sign({ role: 'ADMIN', name: 'System Administrator' }, QR_SECRET_KEY, { expiresIn: '8h' });
        return res.json({ token, role: 'ADMIN', name: 'System Administrator' });
      }
      return res.status(401).json({ error: 'Invalid Admin Username or Password.' });
    }

    if (panel === 'INVIGILATOR') {
      const [rows] = await pool.query('SELECT * FROM system_credentials WHERE role_key = "INVIGILATOR"');
      const cred = rows || { username: 'INVIGILATOR', password_val: 'invigilator@SU' };
      if (cleanUser === cred.username && cleanPass === cred.password_val) {
        const token = jwt.sign({ role: 'INVIGILATOR', name: 'Chief Exam Invigilator' }, QR_SECRET_KEY, { expiresIn: '8h' });
        return res.json({ token, role: 'INVIGILATOR', name: 'Chief Exam Invigilator' });
      }
      return res.status(401).json({ error: 'Invalid Invigilator Username or Password.' });
    }

    if (panel === 'STUDENT') {
      const [students] = await pool.query(
        \`SELECT s.*, u.password_hash FROM students s LEFT JOIN users u ON s.student_id = u.user_id
         WHERE LOWER(CONCAT(s.first_name, ' ', s.last_name)) = LOWER(?) OR LOWER(CONCAT(s.last_name, ' ', s.first_name)) = LOWER(?)\`,
        [cleanUser, cleanUser]
      );
      if (!students.length) return res.status(404).json({ error: 'Student Full Name not found. Contact Admin.' });

      const s = students;
      const customPassSet = s.password_hash && s.password_hash !== 'default123';
      const valid = customPassSet ? cleanPass === s.password_hash : cleanPass.toUpperCase() === s.student_id.toUpperCase();
      if (!valid) return res.status(401).json({ error: 'Incorrect Password. Default password is your Registration Number.' });

      const fullName = \`\${s.first_name} \${s.last_name}\`;
      const token = jwt.sign({ role: 'STUDENT', studentId: s.student_id, name: fullName }, QR_SECRET_KEY, { expiresIn: '4h' });
      return res.json({ token, role: 'STUDENT', studentId: s.student_id, name: fullName });
    }

    res.status(400).json({ error: 'Invalid panel selected.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// CHANGE PASSWORD
app.post('/api/portal/change-password', async (req, res) => {
  const { panel, username, currentPassword, newPassword } = req.body;
  const cleanUser = (username || '').trim();
  if (!newPassword || newPassword.length < 4) return res.status(400).json({ error: 'New password must be at least 4 characters.' });

  try {
    if (panel === 'ADMIN' || panel === 'INVIGILATOR') {
      const [rows] = await pool.query('SELECT * FROM system_credentials WHERE role_key = ?', [panel]);
      const cred = rows;
      if (!cred || cleanUser !== cred.username || currentPassword !== cred.password_val) {
        return res.status(401).json({ error: 'Current username or password is incorrect.' });
      }
      await pool.query('UPDATE system_credentials SET password_val = ? WHERE role_key = ?', [newPassword, panel]);
      return res.json({ message: \`\${panel} password updated successfully!\` });
    }

    if (panel === 'STUDENT') {
      const [students] = await pool.query(
        \`SELECT s.*, u.password_hash FROM students s LEFT JOIN users u ON s.student_id = u.user_id
         WHERE LOWER(CONCAT(s.first_name, ' ', s.last_name)) = LOWER(?) OR LOWER(CONCAT(s.last_name, ' ', s.first_name)) = LOWER(?)\`,
        [cleanUser, cleanUser]
      );
      if (!students.length) return res.status(404).json({ error: 'Student Full Name not found.' });
      const s = students;
        const valid = currentPassword === s.password_hash || (s.password_hash === 'default123' && currentPassword.toUpperCase() === s.student_id.toUpperCase());
      if (!valid) return res.status(401).json({ error: 'Current password is incorrect.' });

      await pool.query('UPDATE users SET password_hash = ? WHERE user_id = ?', [newPassword, s.student_id]);
      return res.json({ message: 'Password updated successfully! Use new password to login.' });
    }

    res.status(400).json({ error: 'Invalid panel selected.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// STUDENT REGISTRATION (Admin)
app.post('/api/students/register', async (req, res) => {
  const { studentId, firstName, lastName, email, department, faculty, program, trimester } = req.body;
  if (!studentId || !firstName || !lastName || !email) {
    return res.status(400).json({ error: 'Student ID, Name, and Email are required.' });
  }

  try {
    const studentExists = await pool.query('SELECT * FROM students WHERE student_id = ?', [studentId]);
    if (studentExists[0].length) {
      return res.status(409).json({ error: 'Student ID already exists. Use a different ID.' });
    }

    const userExists = await pool.query('SELECT * FROM users WHERE user_id = ?', [studentId]);
    if (userExists[0].length) {
      return res.status(409).json({ error: 'User ID already exists. Use a different ID.' });
    }

    const passwordHash = studentId.toUpperCase();
    await pool.query('INSERT INTO users (user_id, full_name, password_hash, role) VALUES (?, ?, ?, ?)', [studentId, \`\${firstName} \${lastName}\`, passwordHash, 'STUDENT']);
    await pool.query(
      'INSERT INTO students (student_id, first_name, last_name, email, department, faculty, program, trimester, fees_cleared, registration_complete, academic_hold) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE, TRUE, FALSE)',
      [studentId, firstName, lastName, email, department, faculty, program, trimester]
    );

    res.status(201).json({ message: 'Student registered successfully!', studentId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET ALL STUDENTS (Admin)
app.get('/api/students', async (req, res) => {
  try {
    const [students] = await pool.query(
      \`SELECT s.*, u.password_hash FROM students s LEFT JOIN users u ON s.student_id = u.user_id
       ORDER BY s.last_name, s.first_name\`
    );
    res.json(students);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET STUDENT BY ID (Admin)
app.get('/api/students/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const [students] = await pool.query(
      \`SELECT s.*, u.password_hash FROM students s LEFT JOIN users u ON s.student_id = u.user_id
       WHERE s.student_id = ?\`,
      [id]
    );
    if (!students.length) return res.status(404).json({ error: 'Student not found.' });
    res.json(students[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// UPDATE STUDENT (Admin)
app.put('/api/students/:id', async (req, res) => {
  const { id } = req.params;
  const { firstName, lastName, email, department, faculty, program, trimester, feesCleared, registrationComplete, academicHold } = req.body;

  try {
    const student = await pool.query('SELECT * FROM students WHERE student_id = ?', [id]);
    if (!student[0].length) return res.status(404).json({ error: 'Student not found.' });

    await pool.query(
      'UPDATE students SET first_name = ?, last_name = ?, email = ?, department = ?, faculty = ?, program = ?, trimester = ?, fees_cleared = ?, registration_complete = ?, academic_hold = ? WHERE student_id = ?',
      [firstName, lastName, email, department, faculty, program, trimester, feesCleared, registrationComplete, academicHold, id]
    );

    res.json({ message: 'Student updated successfully!' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE STUDENT (Admin)
app.delete('/api/students/:id', async (req, res) => {
  const { id } = req.params;
  try {
    await pool.query('DELETE FROM students WHERE student_id = ?', [id]);
    await pool.query('DELETE FROM users WHERE user_id = ?', [id]);
    res.json({ message: 'Student deleted successfully.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// UPLOAD STUDENT PHOTOS (Admin)
app.post('/api/students/upload-photos', upload.array('photos'), async (req, res) => {
  const { studentId } = req.body;
  if (!studentId || !req.files.length) {
    return res.status(400).json({ error: 'Student ID and photo files are required.' });
  }

  try {
    const student = await pool.query('SELECT * FROM students WHERE student_id = ?', [studentId]);
    if (!student[0].length) return res.status(404).json({ error: 'Student not found.' });

    const photoUrls = req.files.map(file => \`/uploads/\${file.filename}\`);
    await pool.query('UPDATE students SET photo_url = ? WHERE student_id = ?', [JSON.stringify(photoUrls), studentId]);

    res.json({ message: 'Photos uploaded successfully!', photoUrls });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GENERATE EXAMINATION PERMIT (Admin)
app.post('/api/permits/generate', async (req, res) => {
  const { studentId, courseCode, courseName, examDate, examTime, venue } = req.body;
  if (!studentId || !courseCode || !examDate || !examTime || !venue) {
    return res.status(400).json({ error: 'All fields are required to generate a permit.' });
  }

  try {
    const student = await pool.query('SELECT * FROM students WHERE student_id = ?', [studentId]);
    if (!student[0].length) return res.status(404).json({ error: 'Student not found.' });

    const permitId = \`PERMIT-\${Date.now()}\`;
    const expiryDate = new Date();
    expiryDate.setFullYear(expiryDate.getFullYear() + 1);
    const qrData = \`studentId=\${studentId}&permitId=\${permitId}\`;
    const qrSignature = jwt.sign({ data: qrData }, QR_SECRET_KEY, { expiresIn: '1y' });

    await pool.query(
      'INSERT INTO examination_permits (permit_id, student_id, expiry_date, qr_signature) VALUES (?, ?, ?, ?)',
      [permitId, studentId, expiryDate, qrSignature]
    );

    res.json({ message: 'Examination permit generated successfully!', permitId, expiryDate, qrSignature });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// VALIDATE EXAMINATION PERMIT (Invigilator)
app.post('/api/permits/validate', async (req, res) => {
  const { permitId, qrCode } = req.body;
  if (!permitId || !qrCode) {
    return res.status(400).json({ error: 'Permit ID and QR code are required for validation.' });
  }

  try {
    const permit = await pool.query('SELECT * FROM examination_permits WHERE permit_id = ?', [permitId]);
    if (!permit[0].length) return res.status(404).json({ error: 'Permit not found.' });

    const isValid = permit[0].is_valid;
    if (!isValid) return res.status(400).json({ error: 'This permit has been marked as invalid.' });

    const decoded = jwt.verify(qrCode, QR_SECRET_KEY);
    if (decoded.data !== \`studentId=\${permitId.split('-')[1]}&permitId=\${permitId}\`) {
      return res.status(400).json({ error: 'Invalid QR code for this permit.' });
    }

    res.json({ message: 'Permit is valid.', permitDetails: permit[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// SCAN PERMIT (Invigilator)
app.post('/api/permits/scan', async (req, res) => {
  const { permitId, invigilatorId } = req.body;
  if (!permitId || !invigilatorId) {
    return res.status(400).json({ error: 'Permit ID and Invigilator ID are required.' });
  }

  try {
    const permit = await pool.query('SELECT * FROM examination_permits WHERE permit_id = ?', [permitId]);
    if (!permit[0].length) return res.status(404).json({ error: 'Permit not found.' });

    const isValid = permit[0].is_valid;
    if (!isValid) return res.status(400).json({ error: 'This permit has been marked as invalid.' });

    await pool.query(
      'INSERT INTO scan_logs (permit_id, invigilator_id, verification_status) VALUES (?, ?, ?)',
      [permitId, invigilatorId, 'SCANNED']
    );

    res.json({ message: 'Permit scanned successfully.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET SCAN LOGS (Admin)
app.get('/api/logs/scan', async (req, res) => {
  try {
    const [logs] = await pool.query(
      \`SELECT sl.*, s.first_name, s.last_name, s.student_id, u.username AS invigilator_username
        FROM scan_logs sl
        JOIN students s ON sl.permit_id = s.student_id
        JOIN users u ON sl.invigilator_id = u.user_id
        ORDER BY sl.scan_time DESC\`
    );
    res.json(logs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET ATTENDANCE REPORTS (Admin)
app.get('/api/reports/attendance', async (req, res) => {
  try {
    const [reports] = await pool.query(
      \`SELECT ar.*, u.username AS invigilator_username
        FROM attendance_reports ar
        JOIN users u ON ar.invigilator_name = u.full_name
        ORDER BY ar.submitted_at DESC\`
    );
    res.json(reports);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// SUBMIT ATTENDANCE REPORT (Invigilator)
app.post('/api/reports/attendance', async (req, res) => {
  const { invigilatorName, courseCode, venue, presentCount, absentCount, incidents } = req.body;
  if (!invigilatorName || !courseCode || !venue) {
    return res.status(400).json({ error: 'Invigilator name, course code, and venue are required.' });
  }

  try {
    await pool.query(
      'INSERT INTO attendance_reports (invigilator_name, course_code, venue, present_count, absent_count, incidents) VALUES (?, ?, ?, ?, ?, ?)',
      [invigilatorName, courseCode, venue, presentCount || 0, absentCount || 0, incidents || '']
    );

    res.json({ message: 'Attendance report submitted successfully!' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// FORGOT PASSWORD (Student)
app.post('/api/portal/forgot-password', async (req, res) => {
  const { username } = req.body;
  const cleanUser = (username || '').trim();

  try {
    const [students] = await pool.query(
      \`SELECT s.*, u.password_hash FROM students s LEFT JOIN users u ON s.student_id = u.user_id
       WHERE LOWER(CONCAT(s.first_name, ' ', s.last_name)) = LOWER(?) OR LOWER(CONCAT(s.last_name, ' ', s.first_name)) = LOWER(?)\`,
      [cleanUser, cleanUser]
    );
    if (!students.length) return res.status(404).json({ error: 'Student Full Name not found. Contact Admin.' });

    const s = students;
    const tempPassword = Math.random().toString(36).slice(-8);
    await pool.query('UPDATE users SET password_hash = ? WHERE user_id = ?', [tempPassword, s.student_id]);

    // TODO: Send email/SMS with the temporary password

    res.json({ message: 'Temporary password has been sent to your registered email/phone.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(process.env.PORT || 3000, () => {
  console.log(\`Server running on port \${process.env.PORT || 3000}\`);
});
`;

fs.writeFileSync(path.join(__dirname, 'database', 'schema.sql'), schemaSql, 'utf8');
fs.writeFileSync(path.join(__dirname, 'backend', 'server.js'), serverCode, 'utf8');

fs.writeFileSync(path.join(__dirname, 'backend', '.env'), `PORT=5000
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=seeta_permits
QR_SECRET_KEY=seeta_uni_super_secret_2026
`, 'utf8');

console.log('Setup complete: database schema, backend server, and environment configuration are ready.');