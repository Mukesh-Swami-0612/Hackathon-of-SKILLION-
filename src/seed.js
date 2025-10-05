import bcrypt from 'bcryptjs';
import { db } from './utils/db.js';

async function main() {
  await db.init();
  const adminEmail = 'admin@mail.com';
  const existing = await db.get('SELECT id FROM users WHERE email = ?', [adminEmail]);
  if (!existing) {
    const hash = await bcrypt.hash('admin123', 10);
    await db.run('INSERT INTO users (email, password_hash, role) VALUES (?,?,?)', [adminEmail, hash, 'recruiter']);
    console.log('Seeded admin user');
  } else {
    console.log('Admin already exists');
  }
  process.exit(0);
}

main();


