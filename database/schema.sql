CREATE DATABASE IF NOT EXISTS seeta_permits;
USE seeta_permits;

CREATE TABLE IF NOT EXISTS system_credentials (
    role_key VARCHAR(30) PRIMARY KEY,
    username VARCHAR(100) NOT NULL,
    password_val VARCHAR(150) NOT NULL,
    security_pin VARCHAR(20) DEFAULT '2026'
);

CREATE TABLE IF NOT EXISTS users (
    user_id VARCHAR(50) PRIMARY KEY,
    full_name VARCHAR(150) NOT NULL,
    password_hash TEXT NOT NULL,
    role ENUM('STUDENT', 'INVIGILATOR', 'ADMIN') NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS students (
    student_id VARCHAR(50) PRIMARY KEY,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL,
    department VARCHAR(100) NOT NULL,
    faculty VARCHAR(150) DEFAULT 'Faculty of Engineering and Technology',
    program VARCHAR(150) DEFAULT 'BSc. Software Engineering',
    trimester VARCHAR(100) DEFAULT 'Trimester 1 (2026)',
    photo_url TEXT,
    fees_cleared BOOLEAN DEFAULT TRUE,
    registration_complete BOOLEAN DEFAULT TRUE,
    academic_hold BOOLEAN DEFAULT FALSE,
    FOREIGN KEY (student_id) REFERENCES users(user_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS exam_sessions (
    exam_id INT AUTO_INCREMENT PRIMARY KEY,
    course_code VARCHAR(20) NOT NULL,
    course_name VARCHAR(150) NOT NULL,
    exam_date DATE NOT NULL,
    exam_time TIME NOT NULL,
    venue VARCHAR(100) NOT NULL
);

CREATE TABLE IF NOT EXISTS examination_permits (
    permit_id VARCHAR(100) PRIMARY KEY,
    student_id VARCHAR(50),
    issue_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expiry_date DATETIME NOT NULL,
    is_valid BOOLEAN DEFAULT TRUE,
    qr_signature TEXT NOT NULL,
    FOREIGN KEY (student_id) REFERENCES students(student_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS scan_logs (
    log_id INT AUTO_INCREMENT PRIMARY KEY,
    permit_id VARCHAR(100),
    invigilator_id VARCHAR(50),
    scan_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    verification_status VARCHAR(30) NOT NULL
);

CREATE TABLE IF NOT EXISTS attendance_reports (
    report_id INT AUTO_INCREMENT PRIMARY KEY,
    invigilator_name VARCHAR(150),
    course_code VARCHAR(30),
    venue VARCHAR(100),
    present_count INT DEFAULT 0,
    absent_count INT DEFAULT 0,
    incidents TEXT,
    submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT IGNORE INTO system_credentials (role_key, username, password_val, security_pin) VALUES
('ADMIN', 'ADMIN', 'admin@SU', '9999'),
('INVIGILATOR', 'INVIGILATOR', 'invigilator@SU', '8888');

INSERT IGNORE INTO users (user_id, full_name, password_hash, role) VALUES
('25/08/BSE/U/0022', 'Justine Nabukeera', 'default123', 'STUDENT');

INSERT IGNORE INTO students (student_id, first_name, last_name, email, department, faculty, program, trimester, fees_cleared, registration_complete, academic_hold) VALUES
('25/08/BSE/U/0022', 'Justine', 'Nabukeera', 'justine@seeta.ac.ug', 'Software Engineering', 'Faculty of Engineering and Technology', 'BSc. Software Engineering', 'Trimester 1 (2026)', TRUE, TRUE, FALSE);

INSERT IGNORE INTO exam_sessions (course_code, course_name, exam_date, exam_time, venue) VALUES
('BSE2101', 'Software Engineering Principles', '2026-12-05', '09:00:00', 'Seeta Main Auditorium'),
('BSE2102', 'Database Management Systems', '2026-12-07', '14:00:00', 'ICT Lab 1');
