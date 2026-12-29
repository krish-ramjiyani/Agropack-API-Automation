const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const adminEmail = process.env.ADMIN_EMAIL || '';
const adminPassword = process.env.ADMIN_PASSWORD || '';

module.exports = {
  baseURL: process.env.BASE_URL || 'https://agropack-backend-1.onrender.com',
  adminEmail,
  adminPassword,
  hasCredentials: Boolean(adminEmail && adminPassword),
  sessionFile: path.join(__dirname, '..', '.auth', 'session.json'),
};
