const fs = require('fs');
const path = require('path');

const files = {
  // UPGRADED BACKEND WITH ADMIN, FINANCE, EXAM SESSIONS & AUDIT LOGS
  'backend/server.js': `require('dotenv').config();
const express = require('express');
const jwt = require('jsonwebtoken');
const mysql = require('mysql2/promise');
const cors = require('cors');

const app = express();
app.use(express.json());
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

// 1. Health Check
app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'OK', database: 'Connected to XAMPP MySQL' });
  } catch (err) {
    res.status(500).json({ status: 'ERROR', message: err.message });
  }
});

// 2. Login Endpoint (Role-Based Access)
app.post('/api/auth/login', async (req, res) => {
  const { userId, password } = req.body;
  try {
    const [rows] = await pool.query('SELECT user_id, role FROM users WHERE user_id = ?', [userId]);
    if (rows.length === 0) return res.status(401).json({ error: 'Invalid User ID' });
    
    // Note: In production, verify bcrypt password hash here
    const user = rows;
    const token = jwt.sign({ userId: user.user_id, role: user.role }, QR_SECRET_KEY, { expiresIn: '8h' });
    res.json({ token, user });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3. Get All Students & Clearance Status (For Registrar / Finance)
app.get('/api/admin/students', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM students ORDER BY student_id ASC');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 4. Toggle Student Eligibility (Fees, Registration, Holds)
app.put('/api/admin/students/:id/clearance', async (req, res) => {
  const studentId = decodeURIComponent(req.params.id);
  const { fees_cleared, registration_complete, academic_hold } = req.body;
  try {
    await pool.query(
      'UPDATE students SET fees_cleared = ?, registration_complete = ?, academic_hold = ? WHERE student_id = ?',
      [fees_cleared, registration_complete, academic_hold, studentId]
    );
    // Automatically revoke existing permits if student loses eligibility
    if (!fees_cleared || !registration_complete || academic_hold) {
      await pool.query('UPDATE examination_permits SET is_valid = FALSE WHERE student_id = ?', [studentId]);
    }
    res.json({ message: 'Clearance updated successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 5. Add New Student (Registrar)
app.post('/api/admin/students', async (req, res) => {
  const { student_id, first_name, last_name, email, department } = req.body;
  try {
    await pool.query('INSERT INTO users (user_id, password_hash, role) VALUES (?, ?, "STUDENT")', [student_id, 'default123']);
    await pool.query(
      'INSERT INTO students (student_id, first_name, last_name, email, department, fees_cleared, registration_complete, academic_hold) VALUES (?, ?, ?, ?, ?, FALSE, TRUE, FALSE)',
      [student_id, first_name, last_name, email, department]
    );
    res.json({ message: 'Student registered successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 6. Get Exam Sessions & Timetable
app.get('/api/exams', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM exam_sessions ORDER BY exam_date, exam_time');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 7. Check Eligibility & Generate Signed Permit (With Exam Timetable)
app.post('/api/permits/generate', async (req, res) => {
  const { studentId } = req.body;
  try {
    const [rows] = await pool.query('SELECT * FROM students WHERE student_id = ?', [studentId]);
    const student = rows;

    if (!student) return res.status(404).json({ error: 'Student not found' });

    if (!student.fees_cleared || !student.registration_complete || student.academic_hold) {
      return res.status(403).json({ 
        eligible: false, 
        reason: \`Clearance Failed — Fees Cleared: \${student.fees_cleared ? 'Yes' : 'No'}, Registered: \${student.registration_complete ? 'Yes' : 'No'}, Academic Hold: \${student.academic_hold ? 'Yes' : 'No'}\`
      });
    }

    const permitId = \`PRM-\${Date.now()}-\${studentId.replace(/\\//g, '-')}\`;
    const expiryDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    const qrPayload = jwt.sign({ permitId, studentId }, QR_SECRET_KEY, { expiresIn: '30d' });

    await pool.query(
      \`INSERT INTO examination_permits (permit_id, student_id, expiry_date, is_valid, qr_signature) 
       VALUES (?, ?, ?, true, ?)\`,
      [permitId, studentId, expiryDate, qrPayload]
    );

    const [exams] = await pool.query('SELECT * FROM exam_sessions ORDER BY exam_date, exam_time');
    res.json({ permitId, qrPayload, student, exams });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 8. Verify Scanned QR Code
app.post('/api/permits/verify', async (req, res) => {
  const { qrToken, invigilatorId, examId } = req.body;
  try {
    const decoded = jwt.verify(qrToken, QR_SECRET_KEY);
    const [rows] = await pool.query(
      \`SELECT p.*, s.first_name, s.last_name, s.department, s.fees_cleared, s.academic_hold 
       FROM examination_permits p 
       JOIN students s ON p.student_id = s.student_id 
       WHERE p.permit_id = ?\`,
      [decoded.permitId]
    );

    const permit = rows;
    const isValid = permit && permit.is_valid && permit.fees_cleared && !permit.academic_hold && new Date() < new Date(permit.expiry_date);
    const status = isValid ? 'VALID' : 'INVALID';

    await pool.query(
      \`INSERT INTO scan_logs (permit_id, invigilator_id, exam_id, verification_status) 
       VALUES (?, ?, ?, ?)\`,
      [decoded.permitId, invigilatorId, examId, status]
    );

    if (!isValid) return res.status(400).json({ valid: false, message: 'Permit revoked, expired, or student has unpaid fees/hold' });

    res.json({
      valid: true,
      student: {
        id: permit.student_id,
        name: \`\${permit.first_name} \${permit.last_name}\`,
        department: permit.department
      }
    });
  } catch (err) {
    res.status(400).json({ valid: false, message: 'Forged or unreadable QR Code' });
  }
});

// 9. Get Live Attendance & Scan Audit Logs
app.get('/api/admin/logs', async (req, res) => {
  try {
    const [rows] = await pool.query(\`
      SELECT l.log_id, l.scan_time, l.verification_status, l.invigilator_id, 
             p.student_id, s.first_name, s.last_name, e.course_code, e.venue
      FROM scan_logs l
      LEFT JOIN examination_permits p ON l.permit_id = p.permit_id
      LEFT JOIN students s ON p.student_id = s.student_id
      LEFT JOIN exam_sessions e ON l.exam_id = e.exam_id
      ORDER BY l.scan_time DESC LIMIT 50
    \`);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(\`🚀 Enhanced Seeta Permit API running on http://localhost:\${PORT}\`));
`,

  // UPGRADED STUDENT PORTAL WITH EXAM TIMETABLE ON PERMIT
  'frontend/src/components/StudentPortal.jsx': `import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';

export default function StudentPortal() {
  const [studentId, setStudentId] = useState('25/08/BSE/U/0022');
  const [permitData, setPermitData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleGeneratePermit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setPermitData(null);

    try {
      const response = await fetch('http://localhost:5000/api/permits/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentId }),
      });
      const data = await response.json();

      if (!response.ok) {
        setError(data.reason || data.error || 'Failed to generate permit.');
      } else {
        setPermitData(data);
      }
    } catch (err) {
      setError('Cannot connect to backend server on port 5000.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ background: '#fff', padding: '25px', borderRadius: '8px', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}>
      <h3>Student Examination Permit Portal</h3>
      <form onSubmit={handleGeneratePermit} style={{ display: 'flex', gap: '10px', marginBottom: '20px' }}>
        <input
          type="text"
          value={studentId}
          onChange={(e) => setStudentId(e.target.value)}
          placeholder="Registration Number (e.g. 25/08/BSE/U/0022)"
          required
          style={{ flex: 1, padding: '10px', fontSize: '16px', borderRadius: '4px', border: '1px solid #ccc' }}
        />
        <button type="submit" disabled={loading} style={{ padding: '10px 20px', background: '#003366', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '16px' }}>
          {loading ? 'Checking Eligibility...' : 'Generate Permit'}
        </button>
      </form>

      {error && (
        <div style={{ padding: '15px', background: '#ffe6e6', color: '#cc0000', borderRadius: '4px', marginBottom: '15px' }}>
          <strong>Not Eligible:</strong> {error}
        </div>
      )}

      {permitData && (
        <div style={{ border: '2px solid #003366', padding: '25px', borderRadius: '8px', maxWidth: '600px', margin: '20px auto' }}>
          <div style={{ textAlign: 'center', borderBottom: '1px solid #ccc', paddingBottom: '15px' }}>
            <h2 style={{ margin: '0 0 5px 0', color: '#003366' }}>SEETA UNIVERSITY</h2>
