import React, { useState, useEffect } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { apiRequest, apiUrl, assetUrl } from '../api';

const DEFAULT_GUIDELINES = [
  '1. This card must be presented to the invigilator upon request during each examination.',
  '2. Entry into the examination hall is strictly prohibited without a valid Examination Permit.',
  '3. Acceptable forms of identification include: a) Original University ID  b) Driving Permit  c) National ID  d) Passport  e) Registration Card',
  '4. Candidates must report to the examination venue at least 30 minutes before the scheduled start time.',
  '5. Mobile phones, tablets, iPads, and unauthorized materials are not permitted inside the examination hall.',
  '6. All students are expected to comply fully with the University Examination Regulations.'
];

const getPermitTheme = (regNo) => {
  let base = { bgColor: '#ffffff', borderColor: '#091342', permitTitle: 'MODULE ONE EXAMINATION PERMIT', guidelines: DEFAULT_GUIDELINES };
  try { const g = JSON.parse(localStorage.getItem('seeta_permit_theme') || '{}'); if (g && typeof g === 'object') base = { ...base, ...g }; } catch {}
  try { const ov = JSON.parse(localStorage.getItem('seeta_permit_ov_' + String(regNo || '').toUpperCase()) || '{}'); if (ov && typeof ov === 'object') base = { ...base, ...ov }; } catch {}
  if (!Array.isArray(base.guidelines) || base.guidelines.length === 0) base.guidelines = DEFAULT_GUIDELINES;
  return base;
};

const downloadPermitFile = async (student, papers, theme) => {
  const c = document.createElement('canvas'); c.width = 1280; c.height = 900;
  const ctx = c.getContext('2d');
  ctx.fillStyle = theme.bgColor || '#ffffff'; ctx.fillRect(0, 0, 1280, 900);
  ctx.strokeStyle = theme.borderColor || '#091342'; ctx.lineWidth = 6; ctx.strokeRect(22, 22, 1236, 856);
  ctx.lineWidth = 2; ctx.strokeRect(32, 32, 1216, 836);
  const logoEl = document.querySelector('.official-permit img[alt="Seeta Logo"]');
  if (logoEl && logoEl.complete) { try { ctx.drawImage(logoEl, 595, 44, 90, 82); } catch {} }
  ctx.fillStyle = '#1e1b2e'; ctx.textAlign = 'center'; ctx.font = 'bold 26px Arial';
  ctx.fillText('SEETA UNIVERSITY', 640, 148);
  ctx.font = 'bold 21px Arial'; ctx.fillText((theme.permitTitle || 'MODULE ONE EXAMINATION PERMIT').toUpperCase(), 640, 178);
  const photoEl = document.querySelector('.official-permit img[alt="Student"]');
  if (photoEl && photoEl.complete) { try { ctx.drawImage(photoEl, 1085, 68, 130, 148); } catch {} }
  else { ctx.fillStyle = '#f8fafc'; ctx.fillRect(1085, 68, 130, 148); ctx.fillStyle = '#475569'; ctx.font = 'bold 12px Arial'; ctx.fillText('PASSPORT PHOTO', 1150, 145); }
  ctx.strokeStyle = theme.borderColor || '#091342'; ctx.lineWidth = 2; ctx.strokeRect(1085, 68, 130, 148);
  ctx.textAlign = 'left'; ctx.fillStyle = '#111827'; ctx.font = 'bold 17px Arial';
  ctx.fillText('Academic Year: ' + (student.academic_year || '2026/2027'), 64, 222);
  ctx.fillText('Trimester: ' + (student.trimester || 'ONE'), 430, 222);
  ctx.fillText('Year of Study: ' + (student.year_of_study || 'TWO'), 730, 222);
  ctx.fillText('Faculty/School: ' + String(student.faculty_name || '').toUpperCase(), 64, 252);
  ctx.fillText('Programme: ' + (student.programme || ''), 730, 252);
  ctx.font = 'bold 18px Arial'; ctx.fillText('Student Details', 64, 290);
  ctx.font = '17px Arial';
  ctx.fillText('Full Name:  ' + (student.full_name || ''), 64, 320);
  ctx.fillText('REG Number:  ' + (student.reg_no || ''), 560, 320);
  ctx.fillText('Gender:  ' + (student.gender || 'M / F'), 980, 320);
  ctx.textAlign = 'center'; ctx.font = 'bold 19px Arial'; ctx.fillText('REGISTERED MODULES', 640, 362);
  const tblX = 64, tblW = 1152;
  ctx.fillStyle = 'rgba(0,0,0,0.04)'; ctx.fillRect(tblX, 376, tblW, 38);
  ctx.strokeStyle = theme.borderColor || '#091342'; ctx.lineWidth = 1.8; ctx.strokeRect(tblX, 376, tblW, 38);
  ctx.textAlign = 'left'; ctx.fillStyle = '#111827'; ctx.font = 'bold 16px Arial';
  ctx.fillText('Module Name', tblX + 14, 401); ctx.fillText('Category', tblX + 490, 401);
  ctx.fillText('Status', tblX + 630, 401); ctx.fillText('Exam Date & Venue', tblX + 835, 401);
  const list = papers.length ? papers : [{ module_code: 'PENDING', module_name: 'No papers assigned yet', paper_type: 'NORMAL', exam_date: 'TBA', venue: 'TBA' }];
  list.slice(0, 6).forEach((p, idx) => {
    const y = 414 + idx * 36; ctx.strokeRect(tblX, y, tblW, 36); ctx.font = '15px Arial';
    ctx.fillText(((p.module_code ? p.module_code + ' - ' : '') + (p.module_name || '')).slice(0, 44), tblX + 14, y + 23);
    ctx.fillText(p.category || 'Core', tblX + 490, y + 23);
    ctx.fillText(p.paper_type === 'RETAKE' ? 'Retake' : 'Normal Progress', tblX + 630, y + 23);
    ctx.fillText((String(p.exam_date || '').split('T')[0] + ' (' + (p.venue || 'TBA') + ')').slice(0, 28), tblX + 835, y + 23);
  });
  const gTop = 414 + Math.min(list.length, 6) * 36 + 34;
  ctx.textAlign = 'center'; ctx.font = 'bold 19px Arial'; ctx.fillText('EXAMINATION GUIDELINES', 520, gTop);
  ctx.textAlign = 'left'; ctx.font = '14.5px Arial';
  (theme.guidelines || DEFAULT_GUIDELINES).forEach((line, idx) => ctx.fillText(String(line).slice(0, 96), 64, gTop + 28 + idx * 24));
  const qr = document.querySelector('.official-permit canvas');
  if (qr) {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(1030, gTop - 6, 176, 198);
    ctx.strokeStyle = theme.borderColor || '#091342'; ctx.strokeRect(1030, gTop - 6, 176, 198);
    ctx.drawImage(qr, 1043, gTop + 4, 150, 150);
    ctx.fillStyle = '#111827'; ctx.textAlign = 'center'; ctx.font = 'bold 12px Arial';
    ctx.fillText(student.reg_no, 1118, gTop + 174);
  }
  const fileName = 'Seeta-Permit-' + String(student.reg_no).replace(/[^A-Za-z0-9]/g, '_') + '.png';
  try {
    const dataUrl = c.toDataURL('image/png');
    if (window.AndroidPermitSaver?.saveBase64Png) {
      const savedPath = window.AndroidPermitSaver.saveBase64Png(dataUrl, fileName);
      if (!String(savedPath).startsWith('ERR:')) { alert('Permit saved to your phone Downloads folder: ' + fileName); return; }
    }
    const r = await apiRequest('/api/permit/render-file', { method: 'POST', body: JSON.stringify({ dataUrl, filename: fileName }) });
    const dlUrl = apiUrl(r.url);
    const win = window.open(dlUrl, '_blank'); if (!win) window.location.href = dlUrl;
    alert('Downloading ' + fileName + ' to your phone Downloads folder!');
  } catch {
    const a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = fileName; a.click();
  }
};

