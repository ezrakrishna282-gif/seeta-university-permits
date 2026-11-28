const fs = require('fs');
const path = require('path');

const files = {
  // 1. UPDATED CSV TEMPLATES WITH LECTURER NAME
  'sample_courses.csv': `faculty,trimester,module_code,module_name,lecturer_name,exam_date,exam_time,venue
Faculty of Engineering and Technology,Trimester 1 (2026),BSE2102,Database Management Systems,Eng. Namukasa Sarah,2026-12-07,09:00:00,ICT Lab 1
Faculty of Engineering and Technology,Trimester 1 (2026),BSE2103,Object Oriented Programming,Mr. Mukasa David,2026-12-09,14:00:00,Main Hall B
Faculty of Engineering and Technology,Trimester 1 (2026),BSE2104,Computer Networks & Security,Dr. Ssekandi Robert,2026-12-11,09:00:00,Engineering Block 2
Faculty of Business and Management,Trimester 1 (2026),BBA1101,Principles of Accounting,CPA Nakato Grace,2026-12-08,09:00:00,Business Auditorium
`,

  // 2. BACKEND: Full Add / Edit / Delete (CRUD) + Lecturer Name + Invigilator Full Name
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

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'OK', database: 'Connected to XAMPP MySQL' });
  } catch (err) {
    res.status(500).json({ status: 'ERROR', message: err.message });
  }
});

// ==========================================
// 1. AUTHENTICATION (Returns Invigilator's Full Name)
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
        const [dbInv] = await pool.query('SELECT full_name FROM users WHERE user_id = "INVIGILATOR"');
        const invName = dbInv.length > 0 ? dbInv.full_name : 'Chief Exam Invigilator';
        const token = jwt.sign({ role: 'INVIGILATOR', id: 'INVIGILATOR', name: invName }, QR_SECRET_KEY, { expiresIn: '8h' });
        return res.json({ token, role: 'INVIGILATOR', id: 'INVIGILATOR', name: invName });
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
// 2. FACULTIES CRUD (Add, Edit, Delete)
// ==========================================
app.get('/api/admin/faculties', async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM faculties ORDER BY faculty_name ASC');
  res.json(rows);
});

app.post('/api/admin/faculties', verifyAuth(['ADMIN']), async (req, res) => {
  const { faculty_name, dean_name } = req.body;
  try {
    await pool.query('INSERT INTO faculties (faculty_name, dean_name) VALUES (?, ?)', [faculty_name.trim(), dean_name?.trim() || '']);
    res.json({ message: \`Faculty "\${faculty_name}" added.\` });
  } catch (err) {
    res.status(400).json({ error: 'Faculty already exists.' });
  }
});

app.put('/api/admin/faculties/:id', verifyAuth(['ADMIN']), async (req, res) => {
  const { faculty_name, dean_name } = req.body;
  try {
    await pool.query('UPDATE faculties SET faculty_name = ?, dean_name = ? WHERE faculty_id = ?', [faculty_name.trim(), dean_name?.trim() || '', req.params.id]);
    res.json({ message: 'Faculty updated successfully.' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/admin/faculties/:id', verifyAuth(['ADMIN']), async (req, res) => {
  try {
    await pool.query('DELETE FROM faculties WHERE faculty_id = ?', [req.params.id]);
    res.json({ message: 'Faculty deleted.' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ==========================================
// 3. STUDENTS CRUD (Add, Bulk, Edit, Delete)
// ==========================================
app.get('/api/admin/students', async (req, res) => {
  const [rows] = await pool.query(\`
    SELECT s.*, 
           (SELECT qr_signature FROM examination_permits p WHERE p.student_id = s.student_id AND p.is_valid = TRUE LIMIT 1) AS active_qr
    FROM students s ORDER BY s.faculty ASC, s.student_id ASC
  \`);
  res.json(rows);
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
    res.json({ message: \`Student \${first_name} \${last_name} registered.\` });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/admin/students/:id', verifyAuth(['ADMIN']), async (req, res) => {
  const studentId = decodeURIComponent(req.params.id);
  const { first_name, last_name, email, faculty, program, trimester, photo_url } = req.body;
  try {
    await pool.query(
      'UPDATE students SET first_name = ?, last_name = ?, email = ?, faculty = ?, program = ?, department = ?, trimester = ?, photo_url = ? WHERE student_id = ?',
      [first_name.trim(), last_name.trim(), email.trim(), faculty.trim(), program.trim(), program.trim(), trimester.trim(), photo_url.trim(), studentId]
    );
    await pool.query('UPDATE users SET full_name = ? WHERE user_id = ?', [\`\${first_name} \${last_name}\`, studentId]);
    res.json({ message: \`Student \${studentId} details updated.\` });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/admin/students/:id', verifyAuth(['ADMIN']), async (req, res) => {
  const studentId = decodeURIComponent(req.params.id);
  try {
    await pool.query('DELETE FROM scan_logs WHERE permit_id IN (SELECT permit_id FROM examination_permits WHERE student_id = ?)', [studentId]);
    await pool.query('DELETE FROM examination_permits WHERE student_id = ?', [studentId]);
    await pool.query('DELETE FROM students WHERE student_id = ?', [studentId]);
