const fs = require('fs');
const path = require('path');

// Create local uploads folder for offline passport photos
const uploadDir = path.join(__dirname, 'backend', 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
  console.log('📁 Created local photo storage folder: backend/uploads/');
}

// 1. Update backend/package.json to include 'multer' for file uploads
const pkgPath = path.join(__dirname, 'backend', 'package.json');
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
pkg.dependencies.multer = '^1.4.5-lts.1';
fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2), 'utf8');
console.log('✅ Added multer to backend/package.json');

// 2. Patch backend/server.js to serve static photos and accept file uploads
const serverPath = path.join(__dirname, 'backend', 'server.js');
let serverCode = fs.readFileSync(serverPath, 'utf8');

const multerSetup = `const multer = require('multer');
const path = require('path');

// Configure local disk storage for student passport photos
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, path.join(__dirname, 'uploads')),
  filename: (req, file, cb) => {
    const uniqueName = \`student-\${Date.now()}\${path.extname(file.originalname)}\`;
    cb(null, uniqueName);
  }
});
const upload = multer({ storage });

// Serve uploaded passport photos locally (100% offline)
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Photo Upload Endpoint
app.post('/api/admin/upload-photo', verifyAuth(['ADMIN']), upload.single('photo'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No photo file selected.' });
  const localPhotoUrl = \`http://localhost:5000/uploads/\${req.file.filename}\`;
  res.json({ photoUrl: localPhotoUrl });
});
`;

if (!serverCode.includes('multer')) {
  serverCode = serverCode.replace("app.use(cors());", "app.use(cors());\n\n" + multerSetup);
  fs.writeFileSync(serverPath, serverCode, 'utf8');
  console.log('✅ Updated backend/server.js with offline photo upload route');
}

// 3. Update AdminDashboard.jsx to include a real "Choose Passport Photo" file picker
const adminPath = path.join(__dirname, 'frontend', 'src', 'components', 'AdminDashboard.jsx');
let adminCode = fs.readFileSync(adminPath, 'utf8');

const uploadHelperCode = `
  // Upload Student Passport Photo from Local Computer
  const handlePhotoUpload = async (e, isEdit = false) => {
    const file = e.target.files;
    if (!file) return;
    const formData = new FormData();
    formData.append('photo', file);

    try {
      const res = await fetch('http://localhost:5000/api/admin/upload-photo', {
        method: 'POST',
        headers: { Authorization: \`Bearer \${authToken}\` },
        body: formData
      });
      const data = await res.json();
      if (data.photoUrl) {
        if (isEdit) {
          setEditingStudent({ ...editingStudent, photo_url: data.photoUrl });
        } else {
          setNewStudent({ ...newStudent, photo_url: data.photoUrl });
        }
        setStatusMsg('📸 Passport photo uploaded and saved locally!');
      }
    } catch (err) {
      setStatusMsg('❌ Photo upload failed.');
    }
  };
`;

if (!adminCode.includes('handlePhotoUpload')) {
  adminCode = adminCode.replace('const parseCSV = (text) => {', uploadHelperCode + '\n  const parseCSV = (text) => {');

  // Replace the Add Student Photo URL input with a File Picker + Preview
  adminCode = adminCode.replace(
    `<input placeholder="Passport Photo URL" value={newStudent.photo_url} onChange={e => setNewStudent({ ...newStudent, photo_url: e.target.value })} required style={{ padding: '8px' }} />`,
    `<div style={{ border: '1px solid #ccc', padding: '8px', borderRadius: '4px', background: '#f8fafc' }}>
                  <label style={{ fontSize: '12px', fontWeight: 'bold', display: 'block', marginBottom: '4px' }}>Upload Student Passport Photo (From PC):</label>
                  <input type="file" accept="image/*" onChange={(e) => handlePhotoUpload(e, false)} />
                  {newStudent.photo_url && <img src={newStudent.photo_url} alt="Preview" style={{ width: '50px', height: '55px', objectFit: 'cover', marginTop: '6px', borderRadius: '4px', border: '1px solid #003366' }} />}
                </div>`
  );

  // Replace the Edit Student Photo URL input with a File Picker + Preview
  adminCode = adminCode.replace(
    `<input value={editingStudent.photo_url} onChange={e => setEditingStudent({ ...editingStudent, photo_url: e.target.value })} placeholder="Photo URL" style={{ gridColumn: '1 / -1', padding: '8px' }} />`,
    `<div style={{ gridColumn: '1 / -1', border: '1px solid #ccc', padding: '8px', borderRadius: '4px', background: '#fff' }}>
                  <label style={{ fontSize: '12px', fontWeight: 'bold', display: 'block', marginBottom: '4px' }}>Replace Passport Photo (From PC):</label>
                  <input type="file" accept="image/*" onChange={(e) => handlePhotoUpload(e, true)} />
                  {editingStudent.photo_url && <img src={editingStudent.photo_url} alt="Preview" style={{ width: '50px', height: '55px', objectFit: 'cover', marginTop: '6px', borderRadius: '4px' }} />}
                </div>`
  );

  fs.writeFileSync(adminPath, adminCode, 'utf8');
  console.log('✅ Updated AdminDashboard.jsx with local PC photo file picker');
}

console.log('\\n🎉 Offline Photo Upload ready! Run "npm.cmd install" inside backend/ to install multer.');
