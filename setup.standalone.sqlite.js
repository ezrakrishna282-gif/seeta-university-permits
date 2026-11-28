const fs = require('fs');
const path = require('path');

// 1. Update backend/package.json to use Node's built-in / pure-JS SQLite (sql.js - zero C++ compiler required!)
const pkgPath = path.join(__dirname, 'backend', 'package.json');
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
pkg.dependencies['sql.js'] = '^1.10.3';
fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2), 'utf8');
console.log('✅ Added zero-dependency sql.js database engine to backend/package.json');

// 2. Create Standalone Database Wrapper (backend/db.js)
// Automatically creates and saves seeta_permits.sqlite in the user's AppData or project folder
const dbWrapperCode = `const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

// Store database in writable user data folder when packaged as .exe, or backend/ when in dev
const dataDir = process.env.SEETA_DATA_DIR || __dirname;
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
const DB_FILE = path.join(dataDir, 'seeta_permits.sqlite');

let dbInstance = null;

function saveDatabase() {
  if (!dbInstance) return;
  const data = dbInstance.export();
  fs.writeFileSync(DB_FILE, Buffer.from(data));
}

async function initDB() {
  if (dbInstance) return dbInstance;
  const SQL = await initSqlJs();

  if (fs.existsSync(DB_FILE)) {
    const fileBuffer = fs.readFileSync(DB_FILE);
    dbInstance = new SQL.Database(fileBuffer);
  } else {
    dbInstance = new SQL.Database();
    seedInitialSchema(dbInstance);
    saveDatabase();
  }
  return dbInstance;
}

function seedInitialSchema(db) {
  db.run(\`
    CREATE TABLE IF NOT EXISTS users (
      user_id TEXT PRIMARY KEY,
      full_name TEXT DEFAULT 'System User',
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS faculties (
      faculty_id INTEGER PRIMARY KEY AUTOINCREMENT,
      faculty_name TEXT UNIQUE NOT NULL,
      dean_name TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS students (
      student_id TEXT PRIMARY KEY,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      email TEXT NOT NULL,
      department TEXT,
      faculty TEXT DEFAULT 'Faculty of Engineering and Technology',
      program TEXT DEFAULT 'Bachelor of Science in Software Engineering',
      trimester TEXT DEFAULT 'Trimester 1 (2026)',
      photo_url TEXT,
      fees_cleared INTEGER DEFAULT 0,
      registration_complete INTEGER DEFAULT 1,
      academic_hold INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS exam_sessions (
      exam_id INTEGER PRIMARY KEY AUTOINCREMENT,
      faculty TEXT DEFAULT 'Faculty of Engineering and Technology',
      trimester TEXT DEFAULT 'Trimester 1 (2026)',
      course_code TEXT NOT NULL,
      course_name TEXT NOT NULL,
      lecturer_name TEXT DEFAULT 'Dr. Ssekandi Robert',
      exam_date TEXT NOT NULL,
      exam_time TEXT NOT NULL,
      venue TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS examination_permits (
      permit_id TEXT PRIMARY KEY,
      student_id TEXT,
      issue_date TEXT DEFAULT CURRENT_TIMESTAMP,
      expiry_date TEXT NOT NULL,
      is_valid INTEGER DEFAULT 1,
      revoked_reason TEXT DEFAULT NULL,
      qr_signature TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS scan_logs (
      log_id INTEGER PRIMARY KEY AUTOINCREMENT,
      permit_id TEXT,
      invigilator_id TEXT,
      exam_id INTEGER,
      module_code TEXT DEFAULT 'GENERAL',
      scan_time TEXT DEFAULT CURRENT_TIMESTAMP,
      verification_status TEXT NOT NULL,
      is_offline_sync INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS invigilator_reports (
      report_id INTEGER PRIMARY KEY AUTOINCREMENT,
      invigilator_id TEXT NOT NULL,
      invigilator_name TEXT DEFAULT 'Chief Exam Invigilator',
      course_code TEXT NOT NULL,
      venue TEXT NOT NULL,
      students_present INTEGER DEFAULT 0,
      incidents TEXT,
      remarks TEXT,
      submitted_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  \`);

  // Pre-seed Seeta University Initial Data so the shared .exe works immediately out-of-the-box!
  db.run(\`
    INSERT OR IGNORE INTO faculties (faculty_name, dean_name) VALUES 
      ('Faculty of Engineering and Technology', 'Dean of Engineering'),
      ('Faculty of Business and Management', 'Dean of Business'),
      ('Faculty of Education and Humanities', 'Dean of Education');

    INSERT OR IGNORE INTO users (user_id, full_name, password_hash, role) VALUES 
      ('INVIGILATOR', 'Chief Exam Invigilator', 'invigilator@SU', 'INVIGILATOR'),
      ('25/08/BSE/U/0022', 'Justine Nabukeera', 'default123', 'STUDENT');

    INSERT OR IGNORE INTO students (student_id, first_name, last_name, email, department, faculty, program, trimester, photo_url, fees_cleared, registration_complete, academic_hold) VALUES 
      ('25/08/BSE/U/0022', 'Justine', 'Nabukeera', 'justine@seeta.ac.ug', 'Bachelor of Science in Software Engineering', 'Faculty of Engineering and Technology', 'Bachelor of Science in Software Engineering', 'Trimester 1 (2026)', 'https://placeholder.com', 1, 1, 0);

    INSERT OR IGNORE INTO exam_sessions (faculty, trimester, course_code, course_name, lecturer_name, exam_date, exam_time, venue) VALUES 
      ('Faculty of Engineering and Technology', 'Trimester 1 (2026)', 'BSE2101', 'Software Engineering Principles', 'Dr. Ssekandi Robert', '2026-12-05', '09:00:00', 'Main Hall A'),
      ('Faculty of Engineering and Technology', 'Trimester 1 (2026)', 'BSE2102', 'Database Management Systems', 'Eng. Namukasa Sarah', '2026-12-07', '09:00:00', 'ICT Lab 1');
  \`);
}

// Helper: Run SELECT queries and return array of objects
async function queryAll(sql, params = []) {
  const db = await initDB();
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}

// Helper: Run INSERT / UPDATE / DELETE and auto-save database file to disk
async function execute(sql, params = []) {
  const db = await initDB();
  db.run(sql, params);
  saveDatabase();
}

module.exports = { initDB, queryAll, execute, dataDir };
`;

fs.writeFileSync(path.join(__dirname, 'backend', 'db.js'), dbWrapperCode, 'utf8');
console.log('✅ Created self-contained SQLite database engine: backend/db.js');

// 3. Rewrite backend/server.js to use the built-in SQLite engine instead of XAMPP MySQL
const standaloneServerCode = `require('dotenv').config();
const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { initDB, queryAll, execute, dataDir } = require('./db');

const app = express();
app.use(express.json({ limit: '10mb' }));
app.use(cors());

const QR_SECRET_KEY = process.env.QR_SECRET_KEY || 'seeta_uni_standalone_secret_2026';

// Local Offline Photo Storage inside writable AppData/uploads
const uploadsPath = path.join(dataDir, 'uploads');
if (!fs.existsSync(uploadsPath)) fs.mkdirSync(uploadsPath, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsPath),
  filename: (req, file, cb) => cb(null, \`student-\${Date.now()}\${path.extname(file.originalname)}\`)
});
const upload = multer({ storage });
app.use('/uploads', express.static(uploadsPath));

const verifyAuth = (roles = []) => (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) return res.status(401).json({ error: 'Unauthorized: Missing token.' });
  const token = authHeader.split(' ');
  try {
    const decoded = jwt.verify(token, QR_SECRET_KEY);
    if (roles.length > 0 && !roles.includes(decoded.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    req.user = decoded;
    next();
  } catch (err) {
    res.status(401).json({ error: 'Session expired.' });
  }
};

app.get('/api/health', async (req, res) => {
  await initDB();
  res.json({ status: 'OK', database: 'Standalone Built-in SQLite Active' });
});

app.post('/api/admin/upload-photo', verifyAuth(['ADMIN']), upload.single('photo'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file selected.' });
  res.json({ photoUrl: \`http://localhost:5000/uploads/\${req.file.filename}\` });
});

// 1. AUTHENTICATION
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
        const rows = await queryAll('SELECT full_name FROM users WHERE user_id = "INVIGILATOR"');
        const invName = rows.length > 0 ? rows.full_name : 'Chief Exam Invigilator';
        const token = jwt.sign({ role: 'INVIGILATOR', id: 'INVIGILATOR', name: invName }, QR_SECRET_KEY, { expiresIn: '8h' });
        return res.json({ token, role: 'INVIGILATOR', id: 'INVIGILATOR', name: invName });
      }

      const invRows = await queryAll('SELECT * FROM users WHERE user_id = ? AND role = "INVIGILATOR"', [cleanLogin]);
      if (invRows.length > 0) {
        const inv = invRows;
        const ok = inv.password_hash.startsWith('$2')
          ? await bcrypt.compare(password, inv.password_hash)
          : inv.password_hash === password;
        if (ok) {
