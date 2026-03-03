// Simple forgot password system - no email required for development
const Database = require('better-sqlite3');
const crypto = require('crypto');
const path = require('path');

const db = new Database(path.join(__dirname, 'data', 'library.db'));

// Generate and display reset token
function generateResetToken(email) {
  const user = db.prepare('SELECT id, email FROM users WHERE email = ?').get(email);
  if (!user) {
    return { success: false, error: 'Email not found' };
  }
  
  const token = crypto.randomBytes(16).toString('hex');
  const expires = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  
  db.prepare('UPDATE users SET password_reset_token = ?, password_reset_expires = ? WHERE id = ?')
    .run(token, expires, user.id);
  
  const resetLink = `http://localhost:3000/reset-password.html?token=${token}&email=${email}`;
  
  return { 
    success: true, 
    token: token,
    resetLink: resetLink,
    email: email,
    expires: expires
  };
}

// Verify reset token
function verifyResetToken(token, email) {
  const user = db.prepare(`
    SELECT id, password_reset_expires 
    FROM users 
    WHERE password_reset_token = ? AND email = ?
  `).get(token, email);
  
  if (!user) {
    return { valid: false, error: 'Invalid token or email' };
  }
  
  if (new Date() > new Date(user.password_reset_expires)) {
    return { valid: false, error: 'Token expired' };
  }
  
  return { valid: true, userId: user.id };
}

// Reset password
function resetPassword(token, email, newPassword) {
  const verification = verifyResetToken(token, email);
  if (!verification.valid) {
    return { success: false, error: verification.error };
  }
  
  const bcrypt = require('bcryptjs');
  const hash = bcrypt.hashSync(newPassword, 10);
  
  db.prepare(`
    UPDATE users 
    SET password_hash = ?, password_reset_token = NULL, password_reset_expires = NULL 
    WHERE id = ?
  `).run(hash, verification.userId);
  
  return { success: true, message: 'Password reset successful' };
}

// CLI interface for testing
if (require.main === module) {
  const args = process.argv.slice(2);
  const command = args[0];
  
  if (command === 'generate' && args[1]) {
    const result = generateResetToken(args[1]);
    if (result.success) {
      console.log('\n=== PASSWORD RESET GENERATED ===');
      console.log('Email:', result.email);
      console.log('Reset Link:', result.resetLink);
      console.log('Token:', result.token);
      console.log('Expires:', result.expires);
      console.log('===============================\n');
      console.log('Click the link above or copy it to your browser');
    } else {
      console.log('Error:', result.error);
    }
  } else if (command === 'verify' && args[1] && args[2]) {
    const result = verifyResetToken(args[1], args[2]);
    console.log('Token verification:', result);
  } else {
    console.log('Usage:');
    console.log('  node simple-reset.js generate <email>');
    console.log('  node simple-reset.js verify <token> <email>');
  }
}

module.exports = { generateResetToken, verifyResetToken, resetPassword };
