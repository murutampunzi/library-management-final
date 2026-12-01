const { sendMail } = require('../config/mail');

async function sendNotificationEmail({ to, subject, title, message }) {
  if (!to) return { skipped: true };
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
      <div style="background: #1e3a8a; color: #ffffff; padding: 16px 24px;">
        <h2 style="margin: 0; font-size: 18px;">Advanced Library Management System</h2>
      </div>
      <div style="padding: 24px; color: #1e293b;">
        <h3 style="margin-top: 0;">${escapeHtml(title || subject)}</h3>
        <p style="line-height: 1.6;">${escapeHtml(message)}</p>
        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
        <p style="font-size: 12px; color: #64748b; margin: 0;">This is an automated notification from your library portal.</p>
      </div>
    </div>
  `;
  return sendMail({ to, subject, text: message, html });
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

module.exports = {
  sendNotificationEmail,
};
