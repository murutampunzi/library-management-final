const nodemailer = require('nodemailer');
const env = require('./env');
const logger = require('../utils/logger');

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;

  if (!env.smtp.user || !env.smtp.pass || env.smtp.host === 'smtp.example.com') {
    return null;
  }

  transporter = nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.secure,
    auth: {
      user: env.smtp.user,
      pass: env.smtp.pass,
    },
  });

  return transporter;
}

async function sendMail({ to, subject, html, text }) {
  const tx = getTransporter();
  if (!tx) {
    logger.info(`[Mail Simulated] To: ${to} | Subject: ${subject}`);
    return { simulated: true };
  }

  try {
    const info = await tx.sendMail({
      from: env.smtp.from,
      to,
      subject,
      text,
      html,
    });
    return { simulated: false, messageId: info.messageId };
  } catch (err) {
    logger.error('Failed to send email:', err.message);
    return { simulated: false, error: err.message };
  }
}

module.exports = {
  getTransporter,
  sendMail,
};
