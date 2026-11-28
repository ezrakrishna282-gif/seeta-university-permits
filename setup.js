const fs = require('fs');
const path = require('path');

// 1. Define Folder Structure
const folders = ['backend', 'database'];
folders.forEach((folder) => {
  if (!fs.existsSync(folder)) {
    fs.mkdirSync(folder, { recursive: true });
    console.log(`📁 Created folder: ${folder}/`);
  }
});

// 2. Define File Contents
const files = {
  'database/schema.sql': `-- Run this inside XAMPP phpMyAdmin (Database: seeta_permits)
CREATE DATABASE IF NOT EXISTS seeta_permits;
USE seeta_permits;

CREATE TABLE users (
    user_id VARCHAR(50) PRIMARY KEY,
    password_hash TEXT NOT NULL,
    role ENUM('STUDENT', 'INVIGILATOR', 'ADMIN', 'FINANCE', 'REGISTRAR') NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE students (
    student_id VARCHAR(50) PRIMARY KEY,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    department VARCHAR(100) NOT NULL,
    photo_url TEXT,
    fees_cleared BOOLEAN DEFAULT FALSE,
    registration_complete BOOLEAN DEFAULT FALSE,
    academic_hold BOOLEAN DEFAULT FALSE,
    FOREIGN KEY (student_id) REFERENCES users(user_id) ON DELETE CASCADE
);

CREATE TABLE exam_sessions (
    exam_id INT AUTO_INCREMENT PRIMARY KEY,
    course_code VARCHAR(20) NOT NULL,
    course_name VARCHAR(150) NOT NULL,
    exam_date DATE NOT NULL,
    exam_time TIME NOT NULL,
    venue VARCHAR(100) NOT NULL
);

CREATE TABLE examination_permits (
    permit_id VARCHAR(100) PRIMARY KEY,
    student_id VARCHAR(50),
    issue_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expiry_date DATETIME NOT NULL,
    is_valid BOOLEAN DEFAULT TRUE,
    qr_signature TEXT NOT NULL,
    FOREIGN KEY (student_id) REFERENCES students(student_id) ON DELETE CASCADE
);

CREATE TABLE scan_logs (
    log_id INT AUTO_INCREMENT PRIMARY KEY,
    permit_id VARCHAR(100),
    invigilator_id VARCHAR(50),
    exam_id INT,
    scan_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    verification_status VARCHAR(20) NOT NULL,
    is_offline_sync BOOLEAN DEFAULT FALSE,
    FOREIGN KEY (permit_id) REFERENCES examination_permits(permit_id),
    FOREIGN KEY (invigilator_id) REFERENCES users(user_id),
    FOREIGN KEY (exam_id) REFERENCES exam_sessions(exam_id)
);

-- Sample Test Data
INSERT INTO users (user_id, password_hash, role) VALUES 
('25/08/BSE/U/0022', 'hashed_password_here', 'STUDENT'),
('INV-001', 'hashed_password_here', 'INVIGILATOR');

INSERT INTO students (student_id, first_name, last_name, email, department, fees_cleared, registration_complete, academic_hold) VALUES 
('25/08/BSE/U/0022', 'Justine', 'Nabukeera', 'justine@seeta.ac.ug', 'Software Engineering', TRUE, TRUE, FALSE);

INSERT INTO exam_sessions (course_code, course_name, exam_date, exam_time, venue) VALUES 
('BSE2101', 'Software Engineering Principles', '2026-12-05', '09:00:00', 'Main Hall A');
`,

  'backend/.env': `PORT=5000
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=
DB_NAME=seeta_permits
QR_SECRET_KEY=seeta_uni_super_secret_2026
`,

  'backend/package.json': JSON.stringify(
    {
      name: 'seeta-permit-backend',
      version: '1.0.0',
      main: 'server.js',
      scripts: {
        start: 'node server.js',
        dev: 'nodemon server.js',
      },
      dependencies: {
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

// Health Check
app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'OK', database: 'Connected to XAMPP MySQL' });
  } catch (err) {
    res.status(500).json({ status: 'ERROR', message: err.message });
  }
});

// 1. Check Eligibility & Generate Signed Permit
app.post('/api/permits/generate', async (req, res) => {
  const { studentId } = req.body;
  try {
    const [rows] = await pool.query('SELECT * FROM students WHERE student_id = ?', [studentId]);
    const student = rows;

    if (!student) return res.status(404).json({ error: 'Student not found' });

    if (!student.fees_cleared || !student.registration_complete || student.academic_hold) {
      return res.status(403).json({ 
        eligible: false, 
        reason: 'Incomplete fees, unregistered courses, or active academic hold.' 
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

    res.json({ permitId, qrPayload, student });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 2. Verify Scanned QR Code
app.post('/api/permits/verify', async (req, res) => {
  const { qrToken, invigilatorId, examId } = req.body;
  try {
    const decoded = jwt.verify(qrToken, QR_SECRET_KEY);
    const [rows] = await pool.query(
      \`SELECT p.*, s.first_name, s.last_name, s.department, s.photo_url 
       FROM examination_permits p 
       JOIN students s ON p.student_id = s.student_id 
       WHERE p.permit_id = ?\`,
      [decoded.permitId]
    );

    const permit = rows;
    const isValid = permit && permit.is_valid && new Date() < new Date(permit.expiry_date);
    const status = isValid ? 'VALID' : 'INVALID';

    await pool.query(
      \`INSERT INTO scan_logs (permit_id, invigilator_id, exam_id, verification_status) 
       VALUES (?, ?, ?, ?)\`,
      [decoded.permitId, invigilatorId, examId, status]
    );

    if (!isValid) return res.status(400).json({ valid: false, message: 'Permit revoked or expired' });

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

// 3. Batch Sync Offline Scans
app.post('/api/scans/sync', async (req, res) => {
  const { offlineLogs } = req.body;
  try {
    for (const log of offlineLogs) {
      await pool.query(
        \`INSERT INTO scan_logs (permit_id, invigilator_id, exam_id, scan_time, verification_status, is_offline_sync) 
         VALUES (?, ?, ?, ?, ?, true)\`,
        [log.permitId, log.invigilatorId, log.examId, new Date(log.scanTime), log.status]
      );
    }
    res.json({ synced: offlineLogs.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(\`🚀 Seeta Permit API running on http://localhost:\${PORT}\`));
`,

  'backend/test.http': `### 1. Test XAMPP Database Connection
GET http://localhost:5000/api/health

### 2. Generate Exam Permit
POST http://localhost:5000/api/permits/generate
Content-Type: application/json

{
  "studentId": "25/08/BSE/U/0022"
}
`,
};

// 3. Write All Files
Object.entries(files).forEach(([filePath, content]) => {
  fs.writeFileSync(path.join(__dirname, filePath), content, 'utf8');
  console.log(`✅ Created file: ${filePath}`);
});

console.log('\\n🎉 Setup complete! Now run: cd backend && npm install && npm run dev');
