const fs = require('fs');
const path = require('path');

const files = {
  // 1. UPDATED CSV TEMPLATES WITH FACULTY, PROGRAM, TRIMESTER & MODULES
  'sample_students.csv': `student_id,first_name,last_name,email,faculty,program,trimester,photo_url,fees_cleared,registration_complete,academic_hold
25/08/BSE/U/0019,Ezra,Ayebale,ezra@seeta.ac.ug,Faculty of Engineering and Technology,Bachelor of Science in Software Engineering,Trimester 1 (2026),https://unsplash.com
25/08/BSE/U/0017,Angella,Naluyange,angella@seeta.ac.ug,Faculty of Engineering and Technology,Bachelor of Science in Software Engineering,Trimester 1 (2026),https://unsplash.com
25/08/BSE/U/0027,Jazil,Kato,jazil@seeta.ac.ug,Faculty of Business and Management,Bachelor of Business Administration,Trimester 1 (2026),https://unsplash.com
25/08/BSE/U/0015,Desire,Kalungi,desire@seeta.ac.ug,Faculty of Engineering and Technology,Bachelor of Science in Software Engineering,Trimester 1 (2026),https://unsplash.com
`,

  'sample_courses.csv': `faculty,trimester,module_code,module_name,exam_date,exam_time,venue
Faculty of Engineering and Technology,Trimester 1 (2026),BSE2102,Database Management Systems,2026-12-07,09:00:00,ICT Lab 1
Faculty of Engineering and Technology,Trimester 1 (2026),BSE2103,Object Oriented Programming,2026-12-09,14:00:00,Main Hall B
Faculty of Engineering and Technology,Trimester 1 (2026),BSE2104,Computer Networks & Security,2026-12-11,09:00:00,Engineering Block 2
Faculty of Business and Management,Trimester 1 (2026),BBA1101,Principles of Accounting,2026-12-08,09:00:00,Business Auditorium
`,

  // 2. BACKEND: Faculty, Program, Trimester & Module Filtering
  'backend/server.js': `require('dotenv').config();
const express = require('express');
const jwt = require('jsonwebtoken');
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

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'OK', database: 'Connected to XAMPP MySQL' });
  } catch (err) {
    res.status(500).json({ status: 'ERROR', message: err.message });
  }
});

// AUTHENTICATION ENDPOINT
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
      if (loginName?.trim() === 'INVIGILATOR' && password === 'invigilator@SU') {
        const token = jwt.sign({ role: 'INVIGILATOR', id: 'INV-001', name: 'Exam Invigilator' }, QR_SECRET_KEY, { expiresIn: '8h' });
        return res.json({ token, role: 'INVIGILATOR', id: 'INV-001', name: 'Exam Invigilator' });
      }
      return res.status(401).json({ error: 'Invalid Invigilator Login Name or Password.' });
    }

    if (role === 'STUDENT') {
      if (!fullName || !regNo) {
        return res.status(400).json({ error: 'Please enter both your Full Name and Registration Number.' });
      }
      const [rows] = await pool.query('SELECT * FROM students WHERE student_id = ?', [regNo.trim()]);
      if (rows.length === 0) {
        return res.status(404).json({ error: 'Registration Number not found in Seeta University records.' });
      }

      const student = rows;
      const dbFullName1 = \`\${student.first_name} \${student.last_name}\`.toLowerCase().trim();
      const dbFullName2 = \`\${student.last_name} \${student.first_name}\`.toLowerCase().trim();
      const inputName = fullName.toLowerCase().replace(/\\s+/g, ' ').trim();

      if (inputName !== dbFullName1 && inputName !== dbFullName2) {
        return res.status(401).json({ error: 'Full Name does not match the Registration Number provided.' });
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

// BULK IMPORT / UPDATE STUDENTS (With Faculty, Course/Program & Trimester)
app.post('/api/admin/students/bulk', async (req, res) => {
  const { students } = req.body;
  let processed = 0;
  try {
    for (const s of students) {
      if (!s.student_id || !s.first_name) continue;
      await pool.query('INSERT IGNORE INTO users (user_id, password_hash, role) VALUES (?, ?, "STUDENT")', [s.student_id.trim(), 'default123']);
      const faculty = s.faculty?.trim() || 'Faculty of Engineering and Technology';
      const program = s.program?.trim() || s.department?.trim() || 'Bachelor of Science in Software Engineering';
      const trimester = s.trimester?.trim() || 'Trimester 1 (2026)';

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
    res.json({ message: \`Successfully imported/updated \${processed} student records across faculties.\` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// BULK IMPORT COURSE UNITS (MODULES)
app.post('/api/admin/exams/bulk', async (req, res) => {
  const { exams } = req.body;
  let added = 0;
  try {
    for (const e of exams) {
      const code = e.module_code || e.course_code;
      const name = e.module_name || e.course_name;
      if (!code || !name) continue;
      const faculty = e.faculty?.trim() || 'Faculty of Engineering and Technology';
      const trimester = e.trimester?.trim() || 'Trimester 1 (2026)';

      await pool.query(
        'INSERT INTO exam_sessions (faculty, trimester, course_code, course_name, exam_date, exam_time, venue) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [faculty, trimester, code.trim(), name.trim(), e.exam_date.trim(), e.exam_time.trim(), e.venue.trim()]
      );
      added++;
    }
    res.json({ message: \`Successfully scheduled \${added} Trimester Course Units (Modules).\` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ADMIN BATCH GENERATE PERMITS
app.post('/api/admin/permits/generate-all', async (req, res) => {
  try {
    const [eligibleStudents] = await pool.query(\`
      SELECT s.* FROM students s
      WHERE s.fees_cleared = TRUE AND s.registration_complete = TRUE AND s.academic_hold = FALSE
        AND s.student_id NOT IN (SELECT student_id FROM examination_permits WHERE is_valid = TRUE AND expiry_date > NOW())
    \`);

    let generatedCount = 0;
    const expiryDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    for (const student of eligibleStudents) {
      const permitId = \`PRM-\${Date.now()}-\${student.student_id.replace(/\\//g, '-')}\`;
      const qrPayload = jwt.sign({ permitId, studentId: student.student_id }, QR_SECRET_KEY, { expiresIn: '30d' });
      await pool.query(
        'INSERT INTO examination_permits (permit_id, student_id, expiry_date, is_valid, qr_signature) VALUES (?, ?, ?, TRUE, ?)',
        [permitId, student.student_id, expiryDate, qrPayload]
      );
      generatedCount++;
    }

    res.json({
      message: generatedCount > 0
        ? \`Batch complete: Generated \${generatedCount} official trimester permits.\`
        : 'All eligible students already have active permits.'
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// STUDENT PORTAL: FETCH ENTIRE PERMIT (Filtered by Student's Faculty & Trimester Modules)
app.get('/api/permits/student/:id', async (req, res) => {
  const studentId = decodeURIComponent(req.params.id);
  try {
    const [studRows] = await pool.query('SELECT * FROM students WHERE student_id = ?', [studentId]);
    if (studRows.length === 0) return res.status(404).json({ error: 'Student registration number not found.' });
    const student = studRows;

    if (!student.fees_cleared || !student.registration_complete || student.academic_hold) {
