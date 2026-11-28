const fs = require('fs');
const path = require('path');

const files = {
  // 1. BACKEND: Add Endpoints to Submit & Fetch Invigilator Reports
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

// BULK IMPORT / UPDATE STUDENTS
app.post('/api/admin/students/bulk', async (req, res) => {
  const { students } = req.body;
  let processed = 0;
  try {
    for (const s of students) {
      if (!s.student_id || !s.first_name) continue;
      await pool.query('INSERT IGNORE INTO users (user_id, password_hash, role) VALUES (?, ?, "STUDENT")', [s.student_id.trim(), 'default123']);
      await pool.query(
        \`INSERT INTO students (student_id, first_name, last_name, email, department, photo_url, fees_cleared, registration_complete, academic_hold)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           first_name = VALUES(first_name), last_name = VALUES(last_name), email = VALUES(email),
           department = VALUES(department), photo_url = VALUES(photo_url), fees_cleared = VALUES(fees_cleared),
           registration_complete = VALUES(registration_complete), academic_hold = VALUES(academic_hold)\`,
        [
          s.student_id.trim(), s.first_name.trim(), s.last_name.trim(), s.email.trim(), s.department.trim(),
          s.photo_url ? s.photo_url.trim() : '',
          Number(s.fees_cleared) === 1 || s.fees_cleared === true,
          Number(s.registration_complete) === 1 || s.registration_complete === true,
          Number(s.academic_hold) === 1 || s.academic_hold === true
        ]
      );
      processed++;
    }
    res.json({ message: \`Successfully imported/updated \${processed} student records.\` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// BULK IMPORT EXAM COURSES
app.post('/api/admin/exams/bulk', async (req, res) => {
  const { exams } = req.body;
  let added = 0;
  try {
    for (const e of exams) {
      if (!e.course_code || !e.course_name) continue;
      await pool.query(
        'INSERT INTO exam_sessions (course_code, course_name, exam_date, exam_time, venue) VALUES (?, ?, ?, ?, ?)',
        [e.course_code.trim(), e.course_name.trim(), e.exam_date.trim(), e.exam_time.trim(), e.venue.trim()]
      );
      added++;
    }
    res.json({ message: \`Successfully scheduled \${added} examination courses.\` });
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
        ? \`Batch complete: Generated \${generatedCount} official permits.\`
        : 'All eligible students already have active permits.'
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// STUDENT PORTAL: FETCH ENTIRE PERMIT
app.get('/api/permits/student/:id', async (req, res) => {
  const studentId = decodeURIComponent(req.params.id);
  try {
    const [studRows] = await pool.query('SELECT * FROM students WHERE student_id = ?', [studentId]);
    if (studRows.length === 0) return res.status(404).json({ error: 'Student registration number not found.' });
    const student = studRows;

    if (!student.fees_cleared || !student.registration_complete || student.academic_hold) {
      return res.status(403).json({ error: 'Access Denied — Incomplete fees, registration, or active academic hold.' });
    }

    const [permitRows] = await pool.query(
      'SELECT * FROM examination_permits WHERE student_id = ? AND is_valid = TRUE AND expiry_date > NOW() ORDER BY issue_date DESC LIMIT 1',
      [studentId]
    );
    if (permitRows.length === 0) {
      return res.status(404).json({ error: 'You are cleared, but the Examinations Office has not generated your permit batch yet.' });
    }

    const [exams] = await pool.query('SELECT * FROM exam_sessions ORDER BY exam_date, exam_time');
    res.json({ permit: permitRows, student, exams });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// INVIGILATOR VERIFICATION
app.post('/api/permits/verify', async (req, res) => {
  const { qrToken, invigilatorId, examId } = req.body;
  try {
    const decoded = jwt.verify(qrToken, QR_SECRET_KEY);
    const [rows] = await pool.query(
      \`SELECT p.*, s.first_name, s.last_name, s.department, s.email, s.photo_url, s.fees_cleared, s.registration_complete, s.academic_hold 
       FROM examination_permits p 
       JOIN students s ON p.student_id = s.student_id 
       WHERE p.permit_id = ?\`,
      [decoded.permitId]
    );

    const permit = rows;
    const hasPhoto = permit && permit.photo_url && permit.photo_url.trim() !== '';
    const isValid = permit && permit.is_valid && permit.fees_cleared && !permit.academic_hold && hasPhoto && new Date() < new Date(permit.expiry_date);
    const status = isValid ? 'VALID' : 'INVALID';

    await pool.query(
      'INSERT INTO scan_logs (permit_id, invigilator_id, exam_id, verification_status) VALUES (?, ?, ?, ?)',
      [decoded.permitId, invigilatorId || 'INV-001', examId || 1, status]
    );

    if (!hasPhoto) {
      return res.status(400).json({ valid: false, message: 'VERIFICATION FAILED: Student passport photo missing from permit.' });
    }
    if (!isValid) {
      return res.status(400).json({ valid: false, message: 'Permit revoked, expired, or student has unpaid fees/hold.' });
    }

    const [exams] = await pool.query('SELECT * FROM exam_sessions ORDER BY exam_date, exam_time');

    res.json({
      valid: true,
      permit: {
        permitId: permit.permit_id,
        issueDate: permit.issue_date,
        expiryDate: permit.expiry_date,
        qrSignature: permit.qr_signature
      },
      student: {
        id: permit.student_id,
        name: \`\${permit.first_name} \${permit.last_name}\`,
        department: permit.department,
        email: permit.email,
        photoUrl: permit.photo_url
      },
