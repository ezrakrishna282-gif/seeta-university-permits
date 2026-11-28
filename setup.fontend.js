const fs = require('fs');
const path = require('path');

// 1. Define Frontend Folder Structure
const folders = ['frontend', 'frontend/src', 'frontend/src/components', 'frontend/public'];
folders.forEach((folder) => {
  if (!fs.existsSync(folder)) {
    fs.mkdirSync(folder, { recursive: true });
    console.log(`📁 Created folder: ${folder}/`);
  }
});

// 2. Define Frontend Files (Vite + React + QRCode)
const files = {
  'frontend/package.json': JSON.stringify(
    {
      name: 'seeta-permit-frontend',
      version: '1.0.0',
      private: true,
      scripts: {
        dev: 'vite',
        build: 'vite build',
      },
      dependencies: {
        react: '^18.2.0',
        'react-dom': '^18.2.0',
        'qrcode.react': '^3.1.0',
      },
      devDependencies: {
        '@vitejs/plugin-react': '^4.2.1',
        vite: '^5.1.4',
      },
    },
    null,
    2
  ),

  'frontend/vite.config.js': `import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { port: 3000 }
});
`,

  'frontend/index.html': `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <link rel="icon" type="image/png" href="/seeta.logo.png" />
    <title>Seeta University - Exam Permit System</title>
  </head>
  <body style="margin: 0; font-family: Arial, sans-serif; background: #f4f6f9;">
    <div id="root"></div>
    <script type="module" src="/src/main.jsx"></script>
  </body>
</html>
`,

  'frontend/src/main.jsx': `import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
`,

  'frontend/src/App.jsx': `import React, { useState } from 'react';
import StudentPortal from './components/StudentPortal';
import AdminDashboard from './components/AdminDashboard';

export default function App() {
  const [activeTab, setActiveTab] = useState('student');

  return (
    <div>
      {/* Navigation Bar */}
      <nav style={{ background: '#003366', color: '#fff', padding: '15px 30px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <img src="/seeta.logo.png" alt="Seeta University logo" style={{ height: '64px', width: '64px', objectFit: 'contain', background: '#fff', borderRadius: '6px', padding: '2px' }} />
          <h2 style={{ margin: 0 }}>Seeta University | Exam Permit System</h2>
        </div>
        <div>
          <button
            onClick={() => setActiveTab('student')}
            style={{ marginRight: '10px', padding: '8px 16px', cursor: 'pointer', background: activeTab === 'student' ? '#ffcc00' : '#fff', border: 'none', borderRadius: '4px', fontWeight: 'bold' }}
          >
            Student Portal
          </button>
          <button
            onClick={() => setActiveTab('admin')}
            style={{ padding: '8px 16px', cursor: 'pointer', background: activeTab === 'admin' ? '#ffcc00' : '#fff', border: 'none', borderRadius: '4px', fontWeight: 'bold' }}
          >
            Admin & Finance Console
          </button>
        </div>
      </nav>

      {/* Active View */}
      <div style={{ padding: '30px', maxWidth: '900px', margin: 'auto' }}>
        {activeTab === 'student' ? <StudentPortal /> : <AdminDashboard />}
      </div>
    </div>
  );
}
`,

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
      setError('Cannot connect to backend server. Ensure Node.js is running on port 5000.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ background: '#fff', padding: '25px', borderRadius: '8px', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}>
      <h3 style={{ display: 'flex', alignItems: 'center' }}>
        <img src="/seeta.logo.png" alt="Seeta University Logo" style={{ width: '40px', height: '40px', marginRight: '10px', objectFit: 'contain' }} />
        Student Examination Permit Portal
      </h3>
      <form onSubmit={handleGeneratePermit} style={{ display: 'flex', gap: '10px', marginBottom: '20px' }}>
        <input
          type="text"
          value={studentId}
          onChange={(e) => setStudentId(e.target.value)}
          placeholder="Enter Registration Number (e.g. 25/08/BSE/U/0022)"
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
        <div style={{ border: '2px solid #003366', padding: '25px', borderRadius: '8px', textAlign: 'center', maxWidth: '450px', margin: '20px auto' }}>
          <img src="/seeta.logo.png" alt="Seeta University" style={{ height: '110px', width: '110px', objectFit: 'contain', marginBottom: '8px' }} />
          <h2 style={{ margin: '0 0 5px 0', color: '#003366' }}>SEETA UNIVERSITY</h2>
          <h4 style={{ margin: '0 0 20px 0', color: '#555' }}>OFFICIAL EXAMINATION PERMIT</h4>
          
          <div style={{ textAlign: 'left', marginBottom: '20px', lineHeight: '1.6' }}>
            <p style={{ margin: 0 }}><strong>Student Name:</strong> {permitData.student.first_name} {permitData.student.last_name}</p>
            <p style={{ margin: 0 }}><strong>Reg Number:</strong> {permitData.student.student_id}</p>
            <p style={{ margin: 0 }}><strong>Department:</strong> {permitData.student.department}</p>
            <p style={{ margin: 0 }}><strong>Clearance Status:</strong> <span style={{ color: 'green', fontWeight: 'bold' }}>CLEARED</span></p>
          </div>

          <div style={{ padding: '15px', background: '#fff', display: 'inline-block', border: '1px solid #ddd' }}>
            <QRCodeSVG value={permitData.qrPayload} size={180} />
          </div>

          <p style={{ fontSize: '12px', color: '#666', marginTop: '10px' }}>Permit ID: {permitData.permitId}</p>
          
          <button
            onClick={() => window.print()}
            style={{ marginTop: '15px', padding: '10px 20px', background: '#28a745', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}
          >
            🖨️ Print / Save PDF
          </button>
        </div>
      )}
    </div>
  );
}
`,

  'frontend/src/components/AdminDashboard.jsx': `import React, { useState } from 'react';

export default function AdminDashboard() {
  const [qrInput, setQrInput] = useState('');
  const [verifyResult, setVerifyResult] = useState(null);

  // Quick Simulator to test Invigilator QR verification from browser
  const handleSimulateScan = async (e) => {
    e.preventDefault();
    setVerifyResult(null);
    try {
      const response = await fetch('http://localhost:5000/api/permits/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qrToken: qrInput,
          invigilatorId: 'INV-001',
          examId: 1
        }),
      });
      const data = await response.json();
      setVerifyResult(data);
    } catch (err) {
      setVerifyResult({ valid: false, message: 'Server connection error' });
    }
  };

  return (
    <div style={{ background: '#fff', padding: '25px', borderRadius: '8px', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}>
      <h3>Admin & Invigilator Verification Simulator</h3>
      <p style={{ color: '#555' }}>
        Manage student clearances in XAMPP phpMyAdmin, or paste a generated QR token below to simulate an Invigilator scan at the exam hall.
      </p>

      <form onSubmit={handleSimulateScan} style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '15px' }}>
        <textarea
          rows="3"
          value={qrInput}
          onChange={(e) => setQrInput(e.target.value)}
          placeholder="Paste signed JWT QR string here to verify..."
          required
          style={{ padding: '10px', fontSize: '14px', borderRadius: '4px', border: '1px solid #ccc' }}
        />
        <button type="submit" style={{ padding: '10px 20px', background: '#003366', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', alignSelf: 'flex-start' }}>
          Verify QR Signature
        </button>
      </form>

      {verifyResult && (
        <div style={{
          marginTop: '20px',
          padding: '15px',
          borderRadius: '4px',
          background: verifyResult.valid ? '#e6ffed' : '#ffe6e6',
          color: verifyResult.valid ? '#006622' : '#cc0000'
        }}>
          {verifyResult.valid ? (
            <div>
              <strong>✅ PERMIT VALIDATED</strong>
              <p style={{ margin: '5px 0 0 0' }}>Student: {verifyResult.student.name} ({verifyResult.student.id})</p>
              <p style={{ margin: '5px 0 0 0' }}>Department: {verifyResult.student.department}</p>
            </div>
          ) : (
            <strong>❌ INVALID PERMIT: {verifyResult.message}</strong>
          )}
        </div>
      )}
    </div>
  );
}
`
};

// 3. Write All Frontend Files
Object.entries(files).forEach(([filePath, content]) => {
  fs.writeFileSync(path.join(__dirname, filePath), content, 'utf8');
  console.log(`✅ Created file: ${filePath}`);
});

// Copy the supplied logo into the frontend public folder
const logoSource = path.join(__dirname, 'seeta.logo.png');
const logoDestination = path.join(__dirname, 'frontend', 'public', 'seeta.logo.png');
if (fs.existsSync(logoSource)) {
  fs.copyFileSync(logoSource, logoDestination);
  console.log('✅ Added Seeta University logo to frontend/public');
}

