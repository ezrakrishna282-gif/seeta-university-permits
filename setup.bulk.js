const fs = require('fs');
const path = require('path');

const files = {
  // 1. SAMPLE CSV TEMPLATES FOR BULK UPLOAD
  'sample_students.csv': `student_id,first_name,last_name,email,department,photo_url,fees_cleared,registration_complete,academic_hold
25/08/BSE/U/0019,Ezra,Ayebale,ezra@seeta.ac.ug,Software Engineering,https://unsplash.com
25/08/BSE/U/0017,Angella,Naluyange,angella@seeta.ac.ug,Software Engineering,https://unsplash.com
25/08/BSE/U/0027,Jazil,Kato,jazil@seeta.ac.ug,Software Engineering,https://unsplash.com
25/08/BSE/U/0015,Desire,Kalungi,desire@seeta.ac.ug,Software Engineering,https://unsplash.com
`,

  'sample_courses.csv': `course_code,course_name,exam_date,exam_time,venue
BSE2102,Database Management Systems,2026-12-07,09:00:00,ICT Lab 1
BSE2103,Object Oriented Programming,2026-12-09,14:00:00,Main Hall B
BSE2104,Computer Networks & Security,2026-12-11,09:00:00,Engineering Block 2
`,

  // 2. UPGRADED BACKEND (Bulk Import, Admin Batch Permit Generation & Photo Verification)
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

// Health Check
app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'OK', database: 'Connected to XAMPP MySQL' });
  } catch (err) {
    res.status(500).json({ status: 'ERROR', message: err.message });
  }
});

// 1. BULK IMPORT / UPDATE STUDENTS (CSV Array)
app.post('/api/admin/students/bulk', async (req, res) => {
  const { students } = req.body; // Array of student objects parsed from CSV
  let processed = 0;

  try {
    for (const s of students) {
      if (!s.student_id || !s.first_name) continue;

      // Ensure user account exists
      await pool.query(
        'INSERT IGNORE INTO users (user_id, password_hash, role) VALUES (?, ?, "STUDENT")',
        [s.student_id.trim(), 'default123']
      );

      // Insert or update student record & clearance automatically
      await pool.query(
        \`INSERT INTO students (student_id, first_name, last_name, email, department, photo_url, fees_cleared, registration_complete, academic_hold)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           first_name = VALUES(first_name),
           last_name = VALUES(last_name),
           email = VALUES(email),
           department = VALUES(department),
           photo_url = VALUES(photo_url),
           fees_cleared = VALUES(fees_cleared),
           registration_complete = VALUES(registration_complete),
           academic_hold = VALUES(academic_hold)\`,
        [
          s.student_id.trim(),
          s.first_name.trim(),
          s.last_name.trim(),
          s.email.trim(),
          s.department.trim(),
          s.photo_url ? s.photo_url.trim() : 'https://placeholder.com',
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

// 2. BULK IMPORT EXAM COURSES / TIMETABLE (CSV Array)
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

// 3. ADMIN BATCH GENERATE PERMITS FOR ALL ELIGIBLE STUDENTS AT ONCE
app.post('/api/admin/permits/generate-all', async (req, res) => {
  try {
    // Find all eligible students who do not currently have a valid active permit
    const [eligibleStudents] = await pool.query(\`
      SELECT s.* FROM students s
      WHERE s.fees_cleared = TRUE 
        AND s.registration_complete = TRUE 
        AND s.academic_hold = FALSE
        AND s.student_id NOT IN (
          SELECT student_id FROM examination_permits WHERE is_valid = TRUE AND expiry_date > NOW()
        )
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
        ? \`Batch complete: Generated \${generatedCount} new official permits for cleared students.\` 
        : 'All eligible students already have active permits.' 
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 4. STUDENT PORTAL: ACCESS & PRINT ADMIN-ISSUED PERMIT (Read-Only for Students)
app.get('/api/permits/student/:id', async (req, res) => {
  const studentId = decodeURIComponent(req.params.id);
  try {
    const [studRows] = await pool.query('SELECT * FROM students WHERE student_id = ?', [studentId]);
    if (studRows.length === 0) return res.status(404).json({ error: 'Student registration number not found.' });
    const student = studRows;

    if (!student.fees_cleared || !student.registration_complete || student.academic_hold) {
      return res.status(403).json({
        error: \`Access Denied — Fees Cleared: \${student.fees_cleared ? 'Yes' : 'No'}, Registered: \${student.registration_complete ? 'Yes' : 'No'}, Academic Hold: \${student.academic_hold ? 'Yes' : 'No'}. Contact Finance/Registrar.\`
      });
    }

    const [permitRows] = await pool.query(
      'SELECT * FROM examination_permits WHERE student_id = ? AND is_valid = TRUE AND expiry_date > NOW() ORDER BY issue_date DESC LIMIT 1',
      [studentId]
    );

    if (permitRows.length === 0) {
      return res.status(404).json({ error: 'You are cleared, but the Examinations Office has not generated your permit batch yet. Please check back shortly.' });
    }

    const [exams] = await pool.query('SELECT * FROM exam_sessions ORDER BY exam_date, exam_time');
    res.json({ permit: permitRows, student, exams });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 5. INVIGILATOR VERIFICATION (Requires Student Photo Match)
app.post('/api/permits/verify', async (req, res) => {
  const { qrToken, invigilatorId, examId } = req.body;
  try {
    const decoded = jwt.verify(qrToken, QR_SECRET_KEY);
    const [rows] = await pool.query(
      \`SELECT p.*, s.first_name, s.last_name, s.department, s.photo_url, s.fees_cleared, s.academic_hold 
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
      [decoded.permitId, invigilatorId, examId, status]
    );

    if (!hasPhoto) {
      return res.status(400).json({ valid: false, message: 'VERIFICATION FAILED: Student passport photo missing from record.' });
    }
    if (!isValid) {
      return res.status(400).json({ valid: false, message: 'Permit revoked, expired, or student has unpaid fees/hold.' });
    }

    res.json({
      valid: true,
      student: {
        id: permit.student_id,
        name: \`\${permit.first_name} \${permit.last_name}\`,
        department: permit.department,
        photoUrl: permit.photo_url
      }
    });
  } catch (err) {
    res.status(400).json({ valid: false, message: 'Forged or unreadable QR Code' });
  }
});

// 6. ADMIN DATA FETCHERS
app.get('/api/admin/students', async (req, res) => {
  const [rows] = await pool.query(\`
    SELECT s.*, 
           (SELECT qr_signature FROM examination_permits p WHERE p.student_id = s.student_id AND p.is_valid = TRUE LIMIT 1) AS active_qr
    FROM students s ORDER BY s.student_id ASC
  \`);
  res.json(rows);
});

app.put('/api/admin/students/:id/clearance', async (req, res) => {
  const studentId = decodeURIComponent(req.params.id);
  const { fees_cleared, registration_complete, academic_hold } = req.body;
  await pool.query(
