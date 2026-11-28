const fs = require('fs');
const path = require('path');

// 1. UPDATE DATABASE SCHEMA (Ensure default Admin, Invigilator & Student credentials exist in MySQL)
const schemaAdditions = `
USE seeta_permits;

CREATE TABLE IF NOT EXISTS system_credentials (
    role_key VARCHAR(30) PRIMARY KEY,
    username VARCHAR(100) NOT NULL,
    password_val VARCHAR(150) NOT NULL,
    security_pin VARCHAR(20) DEFAULT '2026'
);

INSERT IGNORE INTO system_credentials (role_key, username, password_val, security_pin) VALUES
('ADMIN', 'ADMIN', 'admin@SU', '9999'),
('INVIGILATOR', 'INVIGILATOR', 'invigilator@SU', '8888');
`;

fs.appendFileSync(path.join(__dirname, 'database', 'schema.sql'), schemaAdditions, 'utf8');

// 2. UPDATE BACKEND SERVER WITH EXACT LOGIN & FORGOT / CHANGE PASSWORD ROUTES
const serverPath = path.join(__dirname, 'backend', 'server.js');
let serverCode = fs.readFileSync(serverPath, 'utf8');

const authAndPasswordRoutes = `
// Auto-initialize credentials table on server startup
(async () => {
  try {
    await pool.query(\`
      CREATE TABLE IF NOT EXISTS system_credentials (
        role_key VARCHAR(30) PRIMARY KEY,
        username VARCHAR(100) NOT NULL,
        password_val VARCHAR(150) NOT NULL,
        security_pin VARCHAR(20) DEFAULT '2026'
      )
    \`);
    await pool.query(\`
      INSERT IGNORE INTO system_credentials (role_key, username, password_val, security_pin) VALUES
      ('ADMIN', 'ADMIN', 'admin@SU', '9999'),
      ('INVIGILATOR', 'INVIGILATOR', 'invigilator@SU', '8888')
    \`);
  } catch (e) { console.error('Init credentials note:', e.message); }
})();

// UNIFIED PANEL LOGIN (Student, Admin, Invigilator)
app.post('/api/portal/login', async (req, res) => {
  const { panel, username, password } = req.body;
  const cleanUser = (username || '').trim();
  const cleanPass = (password || '').trim();

  try {
    // 1. ADMIN PANEL LOGIN
    if (panel === 'ADMIN') {
      const [rows] = await pool.query('SELECT * FROM system_credentials WHERE role_key = "ADMIN"');
      const cred = rows[0] || { username: 'ADMIN', password_val: 'admin@SU' };
      if (cleanUser === cred.username && cleanPass === cred.password_val) {
        const token = jwt.sign({ role: 'ADMIN', name: 'System Administrator' }, QR_SECRET_KEY, { expiresIn: '8h' });
        return res.json({ token, role: 'ADMIN', name: 'System Administrator', username: cred.username });
      }
      return res.status(401).json({ error: 'Invalid Admin Username or Password.' });
    }

    // 2. INVIGILATOR PANEL LOGIN
    if (panel === 'INVIGILATOR') {
      const [rows] = await pool.query('SELECT * FROM system_credentials WHERE role_key = "INVIGILATOR"');
      const cred = rows[0] || { username: 'INVIGILATOR', password_val: 'invigilator@SU' };
      if (cleanUser === cred.username && cleanPass === cred.password_val) {
        const token = jwt.sign({ role: 'INVIGILATOR', id: 'INVIGILATOR', name: 'Chief Exam Invigilator' }, QR_SECRET_KEY, { expiresIn: '8h' });
        return res.json({ token, role: 'INVIGILATOR', id: 'INVIGILATOR', name: 'Chief Exam Invigilator', username: cred.username });
      }
      // Also allow individual Admin-registered invigilators
      const [invRows] = await pool.query('SELECT * FROM users WHERE (user_id = ? OR full_name = ?) AND password_hash = ? AND role = "INVIGILATOR"', [cleanUser, cleanUser, cleanPass]);
      if (invRows.length > 0) {
        const inv = invRows[0];
        const token = jwt.sign({ role: 'INVIGILATOR', id: inv.user_id, name: inv.full_name }, QR_SECRET_KEY, { expiresIn: '8h' });
        return res.json({ token, role: 'INVIGILATOR', id: inv.user_id, name: inv.full_name, username: inv.user_id });
      }
      return res.status(401).json({ error: 'Invalid Invigilator Username or Password.' });
    }

    // 3. STUDENT PANEL LOGIN (Username = Full Names, Password = Registration Number or updated password)
    if (panel === 'STUDENT') {
      if (!cleanUser || !cleanPass) {
        return res.status(400).json({ error: 'Enter your Full Names and Password (Registration Number).' });
      }
      const [students] = await pool.query(
        \`SELECT s.*, u.password_hash FROM students s
         LEFT JOIN users u ON s.student_id = u.user_id
         WHERE LOWER(CONCAT(s.first_name, ' ', s.last_name)) = LOWER(?)
            OR LOWER(CONCAT(s.last_name, ' ', s.first_name)) = LOWER(?)\`,
        [cleanUser, cleanUser]
      );

      if (students.length === 0) {
        return res.status(404).json({ error: 'Student Full Name not found. Ensure you are registered by Admin.' });
      }

      const student = students[0];
      // Default password is their Registration Number (student.student_id), unless they changed it in users.password_hash
      const customPassSet = student.password_hash && student.password_hash !== 'default123';
      const isValidPass = customPassSet
        ? cleanPass === student.password_hash
        : cleanPass.toUpperCase() === student.student_id.toUpperCase();

      if (!isValidPass) {
        return res.status(401).json({ error: 'Incorrect Password. Default password is your Registration Number.' });
      }

      const fullName = \`\${student.first_name} \${student.last_name}\`;
      const token = jwt.sign({ role: 'STUDENT', studentId: student.student_id, name: fullName }, QR_SECRET_KEY, { expiresIn: '4h' });
      return res.json({ token, role: 'STUDENT', studentId: student.student_id, name: fullName });
    }

    res.status(400).json({ error: 'Invalid panel selected.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// CHANGE PASSWORD ENDPOINT (When user knows current password)
app.post('/api/portal/change-password', async (req, res) => {
  const { panel, username, currentPassword, newPassword } = req.body;
  const cleanUser = (username || '').trim();
  if (!newPassword || newPassword.length < 4) return res.status(400).json({ error: 'New password must be at least 4 characters.' });

  try {
    if (panel === 'ADMIN' || panel === 'INVIGILATOR') {
      const [rows] = await pool.query('SELECT * FROM system_credentials WHERE role_key = ?', [panel]);
      const cred = rows[0];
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
      const s = students[0];
      const customPassSet = s.password_hash && s.password_hash !== 'default123';
      const matchesOld = customPassSet ? currentPassword === s.password_hash : currentPassword.toUpperCase() === s.student_id.toUpperCase();
      if (!matchesOld) return res.status(401).json({ error: 'Current password (or Registration Number) is incorrect.' });

      await pool.query('UPDATE users SET password_hash = ? WHERE user_id = ?', [newPassword, s.student_id]);
      return res.json({ message: 'Student password updated successfully! Use your new password to log in.' });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// FORGOT / RESET PASSWORD ENDPOINT (Uses Verification Details: Email/RegNo for Student, Directorate PIN for Staff)
app.post('/api/portal/forgot-password', async (req, res) => {
  const { panel, username, verificationValue, newPassword } = req.body;
  const cleanUser = (username || '').trim();
  const cleanVerify = (verificationValue || '').trim();
  if (!newPassword || newPassword.length < 4) return res.status(400).json({ error: 'New password must be at least 4 characters.' });

  try {
    if (panel === 'ADMIN' || panel === 'INVIGILATOR') {
      const [rows] = await pool.query('SELECT * FROM system_credentials WHERE role_key = ?', [panel]);
      const cred = rows[0];
      if (!cred || cleanUser !== cred.username || cleanVerify !== cred.security_pin) {
        return res.status(401).json({ error: 'Invalid Username or Directorate Recovery PIN (Default Admin PIN: 9999, Invigilator PIN: 8888).' });
      }
      await pool.query('UPDATE system_credentials SET password_val = ? WHERE role_key = ?', [newPassword, panel]);
      return res.json({ message: \`\${panel} password has been reset! You can now sign in.\` });
    }

    if (panel === 'STUDENT') {
      const [students] = await pool.query(
        \`SELECT * FROM students
         WHERE (LOWER(CONCAT(first_name, ' ', last_name)) = LOWER(?) OR LOWER(CONCAT(last_name, ' ', first_name)) = LOWER(?))
           AND (LOWER(email) = LOWER(?) OR UPPER(student_id) = UPPER(?))\`,
        [cleanUser, cleanUser, cleanVerify, cleanVerify]
      );
      if (!students.length) {
        return res.status(401).json({ error: 'Verification failed. Full Name must match your registered Email or Registration Number.' });
      }
      await pool.query('UPDATE users SET password_hash = ? WHERE user_id = ?', [newPassword, students[0].student_id]);
      return res.json({ message: 'Student password reset successfully! Sign in with your Full Name and new password.' });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
`;

if (!serverCode.includes('/api/portal/login')) {
  serverCode = serverCode.replace("const PORT = process.env.PORT", authAndPasswordRoutes + "\nconst PORT = process.env.PORT");
  fs.writeFileSync(serverPath, serverCode, 'utf8');
}

