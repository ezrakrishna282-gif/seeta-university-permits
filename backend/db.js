const fs = require('fs');
const os = require('os');
const path = require('path');
const initSqlJs = require('sql.js');

const dataDir = process.env.SEETA_DATA_DIR || path.join(process.env.APPDATA || os.homedir(), 'SeetaPermitSystem');
const databasePath = path.join(dataDir, 'seeta_permits.sqlite');
let database;
let initialization;

function persist() {
  const bytes = database.export();
  const temporaryPath = `${databasePath}.tmp`;
  fs.writeFileSync(temporaryPath, Buffer.from(bytes));
  fs.renameSync(temporaryPath, databasePath);
}

function tableColumns(tableName) {
  return database.exec(`PRAGMA table_info(${tableName})`)[0]?.values.map((row) => row[1]) || [];
}

function addColumnIfMissing(tableName, columnName, definition) {
  if (!tableColumns(tableName).includes(columnName)) {
    database.run(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition}`);
  }
}

function seed() {
  const statements = [
    `CREATE TABLE IF NOT EXISTS su_staff (
      username TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      password TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('ADMIN', 'INVIGILATOR')),
      security_pin TEXT NOT NULL DEFAULT ''
    )`,
    `CREATE TABLE IF NOT EXISTS su_faculties (
      faculty_id INTEGER PRIMARY KEY AUTOINCREMENT,
      faculty_name TEXT NOT NULL UNIQUE,
      dean_name TEXT NOT NULL DEFAULT ''
    )`,
    `CREATE TABLE IF NOT EXISTS su_lecturers (
      lecturer_id INTEGER PRIMARY KEY AUTOINCREMENT,
      lecturer_name TEXT NOT NULL,
      faculty_name TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT ''
    )`,
    `CREATE TABLE IF NOT EXISTS su_modules (
      module_id INTEGER PRIMARY KEY AUTOINCREMENT,
      faculty_name TEXT NOT NULL,
      course_name TEXT NOT NULL DEFAULT '',
      module_code TEXT NOT NULL,
      module_name TEXT NOT NULL,
      lecturer_name TEXT NOT NULL DEFAULT '',
      invigilator_name TEXT NOT NULL DEFAULT '',
      exam_date TEXT NOT NULL,
      exam_time TEXT NOT NULL,
      venue TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS su_students (
      reg_no TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      faculty_name TEXT NOT NULL DEFAULT '',
      programme TEXT NOT NULL DEFAULT '',
      fees_cleared INTEGER NOT NULL DEFAULT 0,
      course_registered INTEGER NOT NULL DEFAULT 1,
      has_hold INTEGER NOT NULL DEFAULT 0,
      permit_status INTEGER NOT NULL DEFAULT 0,
      attended_exam INTEGER NOT NULL DEFAULT 0,
      total_fees REAL NOT NULL DEFAULT 0,
      amount_paid REAL NOT NULL DEFAULT 0,
      photo_url TEXT NOT NULL DEFAULT '',
      custom_password TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS su_student_papers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reg_no TEXT NOT NULL,
      faculty_name TEXT NOT NULL,
      course_name TEXT NOT NULL DEFAULT '',
      module_code TEXT NOT NULL,
      module_name TEXT NOT NULL,
      lecturer_name TEXT NOT NULL DEFAULT '',
      invigilator_name TEXT NOT NULL DEFAULT '',
      exam_date TEXT NOT NULL,
      exam_time TEXT NOT NULL,
      venue TEXT NOT NULL,
      FOREIGN KEY (reg_no) REFERENCES su_students(reg_no) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS su_exam_reports (
      report_id INTEGER PRIMARY KEY AUTOINCREMENT,
      invigilator_name TEXT NOT NULL,
      faculty_name TEXT NOT NULL DEFAULT '',
      module_code TEXT NOT NULL DEFAULT '',
      module_name TEXT NOT NULL DEFAULT '',
      venue TEXT NOT NULL,
      exam_date TEXT NOT NULL,
      present_count INTEGER NOT NULL DEFAULT 0,
      absent_count INTEGER NOT NULL DEFAULT 0,
      malpractice_notes TEXT NOT NULL DEFAULT '',
      general_remarks TEXT NOT NULL DEFAULT '',
      submitted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      synced INTEGER NOT NULL DEFAULT 1
    )`,
    `CREATE TABLE IF NOT EXISTS su_audit_logs (
      log_id INTEGER PRIMARY KEY AUTOINCREMENT,
      reg_no TEXT NOT NULL,
      qr_token TEXT NOT NULL,
      result TEXT NOT NULL,
      venue TEXT NOT NULL,
      scan_time TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      synced INTEGER NOT NULL DEFAULT 1
    )`,
    `CREATE TABLE IF NOT EXISTS su_app_settings (
      setting_key TEXT PRIMARY KEY,
      setting_value TEXT NOT NULL
    )`
  ];
  for (const statement of statements) database.run(statement);

  addColumnIfMissing('su_staff', 'security_pin', "TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing('su_exam_reports', 'synced', 'INTEGER NOT NULL DEFAULT 1');
  addColumnIfMissing('su_audit_logs', 'synced', 'INTEGER NOT NULL DEFAULT 1');

  database.run(`INSERT OR IGNORE INTO su_staff (username, full_name, password, role, security_pin) VALUES
    ('ADMIN', 'System Administrator', 'admin@SU', 'ADMIN', '9999'),
    ('INVIGILATOR', 'Dr. Sarah Namukasa', 'invigilator@SU', 'INVIGILATOR', '8888')`);
  database.run(`INSERT OR IGNORE INTO su_faculties (faculty_name, dean_name) VALUES
    ('Faculty of Engineering and Technology', 'Dr. Ssekandi Robert'),
    ('Faculty of Business and Management', 'CPA Nakato Grace')`);
  database.run(`INSERT OR IGNORE INTO su_lecturers (lecturer_name, faculty_name, email) VALUES
    ('Eng. Namukasa Sarah', 'Faculty of Engineering and Technology', 'snamukasa@seeta.ac.ug'),
    ('Mr. Mukasa David', 'Faculty of Engineering and Technology', 'dmukasa@seeta.ac.ug')`);
  database.run(`INSERT OR IGNORE INTO su_modules
    (module_id, faculty_name, course_name, module_code, module_name, lecturer_name, invigilator_name, exam_date, exam_time, venue) VALUES
    (1, 'Faculty of Engineering and Technology', 'BSc. Software Engineering', 'BSE2101', 'Software Engineering Principles', 'Eng. Namukasa Sarah', 'Dr. Sarah Namukasa', '2026-12-05', '09:00 AM - 12:00 PM', 'Main Hall A'),
    (2, 'Faculty of Engineering and Technology', 'BSc. Software Engineering', 'BSE2102', 'Database Management Systems', 'Mr. Mukasa David', 'Dr. Sarah Namukasa', '2026-12-08', '02:00 PM - 05:00 PM', 'ICT Lab 1')`);
  database.run(`INSERT OR IGNORE INTO su_students
    (reg_no, full_name, email, faculty_name, programme, fees_cleared, course_registered, has_hold, permit_status, total_fees, amount_paid) VALUES
    ('25/08/BSE/U/0022', 'NABUKEERA JUSTINE', 'justine@seeta.ac.ug', 'Faculty of Engineering and Technology', 'BSc. Software Engineering', 1, 1, 0, 1, 1850000, 1850000),
    ('25/08/BSE/U/0019', 'AYEBALE EZRA KWAGALA', 'ezra@seeta.ac.ug', 'Faculty of Engineering and Technology', 'BSc. Software Engineering', 1, 1, 0, 1, 1850000, 1850000),
    ('25/08/BSE/U/0017', 'NALUYANGE ANGELLA', 'angella@seeta.ac.ug', 'Faculty of Engineering and Technology', 'BSc. Software Engineering', 0, 1, 0, 0, 1850000, 950000)`);
  database.run(`INSERT INTO su_student_papers
    (reg_no, faculty_name, course_name, module_code, module_name, lecturer_name, invigilator_name, exam_date, exam_time, venue)
    SELECT ?, faculty_name, course_name, module_code, module_name, lecturer_name, invigilator_name, exam_date, exam_time, venue
    FROM su_modules WHERE module_id = ? AND NOT EXISTS
    (SELECT 1 FROM su_student_papers WHERE reg_no = ? AND module_code = su_modules.module_code)`, ['25/08/BSE/U/0022', 1, '25/08/BSE/U/0022']);
  database.run(`INSERT INTO su_student_papers
    (reg_no, faculty_name, course_name, module_code, module_name, lecturer_name, invigilator_name, exam_date, exam_time, venue)
    SELECT ?, faculty_name, course_name, module_code, module_name, lecturer_name, invigilator_name, exam_date, exam_time, venue
    FROM su_modules WHERE module_id = ? AND NOT EXISTS
    (SELECT 1 FROM su_student_papers WHERE reg_no = ? AND module_code = su_modules.module_code)`, ['25/08/BSE/U/0022', 2, '25/08/BSE/U/0022']);
  database.run(`INSERT INTO su_student_papers
    (reg_no, faculty_name, course_name, module_code, module_name, lecturer_name, invigilator_name, exam_date, exam_time, venue)
    SELECT ?, faculty_name, course_name, module_code, module_name, lecturer_name, invigilator_name, exam_date, exam_time, venue
    FROM su_modules WHERE module_id = ? AND NOT EXISTS
    (SELECT 1 FROM su_student_papers WHERE reg_no = ? AND module_code = su_modules.module_code)`, ['25/08/BSE/U/0019', 1, '25/08/BSE/U/0019']);
}

async function initDB() {
  if (!initialization) {
    initialization = (async () => {
      fs.mkdirSync(dataDir, { recursive: true });
      const wasmPath = require.resolve('sql.js/dist/sql-wasm.wasm');
      const SQL = await initSqlJs({ locateFile: () => wasmPath });
      if (fs.existsSync(databasePath)) {
        database = new SQL.Database(fs.readFileSync(databasePath));
      } else {
        database = new SQL.Database();
      }
      seed();
      persist();
      return database;
    })();
  }
  return initialization;
}

async function all(sql, params = []) {
  await initDB();
  const statement = database.prepare(sql);
  try {
    statement.bind(params);
    const rows = [];
    while (statement.step()) rows.push(statement.getAsObject());
    return rows;
  } finally {
    statement.free();
  }
}

async function get(sql, params = []) {
  const rows = await all(sql, params);
  return rows[0] || null;
}

async function run(sql, params = []) {
  await initDB();
  database.run(sql, params);
  const changes = database.getRowsModified();
  const result = await get('SELECT last_insert_rowid() AS lastInsertRowid');
  persist();
  return { changes, lastInsertRowid: result?.lastInsertRowid || 0 };
}

async function transaction(callback) {
  await initDB();
  database.run('BEGIN');
  try {
    const result = await callback({ all, get, run: async (sql, params = []) => {
      database.run(sql, params);
      return { changes: database.getRowsModified() };
    } });
    database.run('COMMIT');
    persist();
    return result;
  } catch (error) {
    database.run('ROLLBACK');
    throw error;
  }
}

module.exports = { all, dataDir, databasePath, get, initDB, run, transaction };
