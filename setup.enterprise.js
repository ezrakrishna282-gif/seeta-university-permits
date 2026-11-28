const fs = require('fs');
const path = require('path');

const files = {
  // 1. UPDATE BACKEND PACKAGE.JSON (Add bcryptjs for password security)
  'backend/package.json': JSON.stringify(
    {
      name: 'seeta-permit-backend',
      version: '2.0.0',
      main: 'server.js',
      scripts: {
        start: 'node server.js',
        dev: 'nodemon server.js',
      },
      dependencies: {
        bcryptjs: '^2.4.3',
        cors: '^2.8.5',
        dotenv: '^16.4.5',
        express: '^4.19.2',
        jsonwebtoken: '^9.0.2',
        mysql2: '^3.9.7',
      },
      devDependencies: {
        nodemon: '^3.1.0',
      },
    },
    null,
    2
  ),

  // 2. ENTERPRISE BACKEND SERVER (JWT Middleware, Bcrypt Hashing, Duplicate Entry Alert, CSV Export & Permit Revocation)
  'backend/server.js': `require('dotenv').config();
const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const mysql = require('mysql2/promise');
const cors = require('cors');

const app = express();
app.use(express.json({ limit: '10mb' }));
app.use(cors());

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10
});

const QR_SECRET_KEY = process.env.QR_SECRET_KEY;

// JWT Authentication Middleware
const verifyAuth = (roles = []) => (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) return res.status(401).json({ error: 'Unauthorized: Missing security token.' });
  const token = authHeader.split(' ');
  try {
    const decoded = jwt.verify(token, QR_SECRET_KEY);
    if (roles.length > 0 && !roles.includes(decoded.role)) {
      return res.status(403).json({ error: 'Forbidden: Insufficient privileges.' });
    }
    req.user = decoded;
    next();
  } catch (err) {
    res.status(401).json({ error: 'Session expired. Please log in again.' });
  }
};

// Health Check
app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'OK', database: 'Connected to XAMPP MySQL', version: '2.0 Enterprise' });
  } catch (err) {
    res.status(500).json({ status: 'ERROR', message: err.message });
  }
});

// ==========================================
// 1. SECURE AUTHENTICATION
// ==========================================
app.post('/api/auth/login', async (req, res) => {
  const { role, fullName, regNo, loginName, password } = req.body;
  try {
    if (role === 'ADMIN') {
      if (loginName?.trim() === 'ADMIN' && password === 'admin@SU') {
        const token = jwt.sign({ role: 'ADMIN', name: 'System Administrator' }, QR_SECRET_KEY, { expiresIn: '8h' });
        return res.json({ token, role: 'ADMIN', name: 'System Administrator' });
      }
      return res.status(401).json({ error: 'Invalid Admin Login Name or Password.' });
    }

    if (role === 'INVIGILATOR') {
      const cleanLogin = loginName?.trim();
      if (cleanLogin === 'INVIGILATOR' && password === 'invigilator@SU') {
        const token = jwt.sign({ role: 'INVIGILATOR', id: 'INVIGILATOR', name: 'Chief Exam Invigilator' }, QR_SECRET_KEY, { expiresIn: '8h' });
        return res.json({ token, role: 'INVIGILATOR', id: 'INVIGILATOR', name: 'Chief Exam Invigilator' });
      }

      const [invRows] = await pool.query('SELECT * FROM users WHERE user_id = ? AND role = "INVIGILATOR"', [cleanLogin]);
      if (invRows.length > 0) {
        const inv = invRows;
        const passwordValid = inv.password_hash.startsWith('$2')
          ? await bcrypt.compare(password, inv.password_hash)
          : inv.password_hash === password;

        if (passwordValid) {
          const token = jwt.sign({ role: 'INVIGILATOR', id: inv.user_id, name: inv.full_name }, QR_SECRET_KEY, { expiresIn: '8h' });
          return res.json({ token, role: 'INVIGILATOR', id: inv.user_id, name: inv.full_name });
        }
      }
      return res.status(401).json({ error: 'Invigilator not registered by Admin or invalid password.' });
    }

    if (role === 'STUDENT') {
      if (!fullName || !regNo) {
        return res.status(400).json({ error: 'Please enter both your Full Name and Registration Number.' });
      }
      const [rows] = await pool.query('SELECT * FROM students WHERE student_id = ?', [regNo.trim()]);
      if (rows.length === 0) {
        return res.status(404).json({ error: 'Student not registered in the system. Contact the Administrator.' });
      }

      const student = rows;
      const dbFullName1 = \`\${student.first_name} \${student.last_name}\`.toLowerCase().trim();
      const dbFullName2 = \`\${student.last_name} \${student.first_name}\`.toLowerCase().trim();
      const inputName = fullName.toLowerCase().replace(/\\s+/g, ' ').trim();

      if (inputName !== dbFullName1 && inputName !== dbFullName2) {
        return res.status(401).json({ error: 'Full Name does not match the Registration Number registered by Admin.' });
      }

      const token = jwt.sign({ role: 'STUDENT', studentId: student.student_id }, QR_SECRET_KEY, { expiresIn: '4h' });
      return res.json({
        token,
        role: 'STUDENT',
        studentId: student.student_id,
        name: \`\${student.first_name} \${student.last_name}\`
      });
    }

    res.status(400).json({ error: 'Invalid login role selected.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 2. ADMIN REGISTRATION & MANAGEMENT ENDPOINTS
// ==========================================
app.get('/api/admin/faculties', async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM faculties ORDER BY faculty_name ASC');
  res.json(rows);
});

app.post('/api/admin/faculties', verifyAuth(['ADMIN']), async (req, res) => {
  const { faculty_name, dean_name } = req.body;
  try {
    await pool.query('INSERT INTO faculties (faculty_name, dean_name) VALUES (?, ?)', [faculty_name.trim(), dean_name?.trim() || '']);
    res.json({ message: \`Faculty "\${faculty_name}" registered successfully.\` });
  } catch (err) {
    res.status(400).json({ error: 'Faculty already exists or invalid data.' });
  }
});

app.post('/api/admin/students/single', verifyAuth(['ADMIN']), async (req, res) => {
  const { student_id, first_name, last_name, email, faculty, program, trimester, photo_url, fees_cleared } = req.body;
  try {
    await pool.query('INSERT IGNORE INTO users (user_id, full_name, password_hash, role) VALUES (?, ?, "default123", "STUDENT")', [student_id.trim(), \`\${first_name} \${last_name}\`]);
    await pool.query(
      \`INSERT INTO students (student_id, first_name, last_name, email, department, faculty, program, trimester, photo_url, fees_cleared, registration_complete, academic_hold)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE, FALSE)\`,
      [student_id.trim(), first_name.trim(), last_name.trim(), email.trim(), program.trim(), faculty.trim(), program.trim(), trimester.trim(), photo_url?.trim() || '', Boolean(fees_cleared)]
    );
    res.json({ message: \`Student \${first_name} \${last_name} (\${student_id}) registered successfully.\` });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/admin/students/bulk', verifyAuth(['ADMIN']), async (req, res) => {
  const { students } = req.body;
  let processed = 0;
  try {
    for (const s of students) {
      if (!s.student_id || !s.first_name) continue;
      const faculty = s.faculty?.trim() || 'Faculty of Engineering and Technology';
      const program = s.program?.trim() || s.department?.trim() || 'Bachelor of Science in Software Engineering';
      const trimester = s.trimester?.trim() || 'Trimester 1 (2026)';

      await pool.query('INSERT IGNORE INTO faculties (faculty_name) VALUES (?)', [faculty]);
      await pool.query('INSERT IGNORE INTO users (user_id, full_name, password_hash, role) VALUES (?, ?, "default123", "STUDENT")', [s.student_id.trim(), \`\${s.first_name} \${s.last_name}\`]);

      await pool.query(
        \`INSERT INTO students (student_id, first_name, last_name, email, department, faculty, program, trimester, photo_url, fees_cleared, registration_complete, academic_hold)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           first_name = VALUES(first_name), last_name = VALUES(last_name), email = VALUES(email),
           department = VALUES(department), faculty = VALUES(faculty), program = VALUES(program),
           trimester = VALUES(trimester), photo_url = VALUES(photo_url), fees_cleared = VALUES(fees_cleared),
           registration_complete = VALUES(registration_complete), academic_hold = VALUES(academic_hold)\`,
        [
          s.student_id.trim(), s.first_name.trim(), s.last_name.trim(), s.email.trim(),
          program, faculty, program, trimester,
          s.photo_url ? s.photo_url.trim() : '',
          Number(s.fees_cleared) === 1 || s.fees_cleared === true,
          Number(s.registration_complete) === 1 || s.registration_complete === true,
          Number(s.academic_hold) === 1 || s.academic_hold === true
        ]
      );
      processed++;
    }
    res.json({ message: \`Successfully registered/updated \${processed} students in bulk.\` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/exams/single', verifyAuth(['ADMIN']), async (req, res) => {
  const { faculty, trimester, module_code, module_name, exam_date, exam_time, venue } = req.body;
  try {
    await pool.query(
      'INSERT INTO exam_sessions (faculty, trimester, course_code, course_name, exam_date, exam_time, venue) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [faculty.trim(), trimester.trim(), module_code.trim(), module_name.trim(), exam_date, exam_time, venue.trim()]
    );
    res.json({ message: \`Module \${module_code} - \${module_name} registered successfully.\` });
  } catch (err) {
