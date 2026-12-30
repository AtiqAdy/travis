import nodemailer from "nodemailer";

export function createMailer(config) {
  const transport = config.smtp
    ? nodemailer.createTransport({
        host: config.smtp.host,
        port: config.smtp.port,
        secure: config.smtp.port === 465,
        auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
      })
    : null;

  // Returns true if sent. A mail failure must never lose the access request.
  async function send(to, subject, text) {
    if (!transport) {
      console.log(`[mail not configured] To: ${to}\nSubject: ${subject}\n${text}\n`);
      return false;
    }
    try {
      await transport.sendMail({ from: config.smtp.from, to, subject, text });
      return true;
    } catch (err) {
      console.warn("Could not send email:", err.message);
      return false;
    }
  }

  return {
    sendVerification: (email, token) =>
      send(
        email,
        "Verify your TRAVIS email",
        `Open this link within 24 hours to verify your email:\n${config.webUrl}/authorities/verify?token=${token}`
      ),
    sendReset: (email, token) =>
      send(
        email,
        "Reset your TRAVIS password",
        `Open this link within 1 hour to choose a new password:\n${config.webUrl}/reset-password?token=${token}\n\nIf you did not ask for this, ignore this email.`
      ),
    notifyAlerts: (adminEmail, messages) =>
      send(
        adminEmail,
        messages.length === 1 ? "TRAVIS alert" : `TRAVIS: ${messages.length} new alerts`,
        `${messages.join("\n")}\n\nSee ${config.webUrl}/admin/alerts`
      ),
    notifyAdmin: (adminEmail, { fullName, organization, email }) =>
      send(
        adminEmail,
        "New TRAVIS access request",
        `${fullName} (${organization}, ${email}) requested access.\nReview it at ${config.webUrl}/admin/approvals`
      ),
  };
}
