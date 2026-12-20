import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { isEmailConfigured, isProduction } from "./env";

type Email = { to: string; subject: string; html: string; text: string };

let transporter: Transporter | null = null;

function getTransporter() {
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT || 465);
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || "smtp.gmail.com",
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
    });
  }
  return transporter;
}

/**
 * Sends an email through Gmail SMTP.
 * In development without SMTP settings, the email is printed to the terminal
 * instead, so sign-up and password reset can be tested before Gmail is set up.
 */
/** Reserved test domains (RFC 2606) can never receive mail; sending would only bounce back to our Gmail inbox. */
const UNDELIVERABLE = /@(?:[\w-]+\.)*(?:example\.(?:com|net|org)|test|invalid|localhost)$/i;

export async function sendEmail(email: Email): Promise<void> {
  if (UNDELIVERABLE.test(email.to.trim())) {
    console.log(`Email to ${email.to} skipped (test address that can't receive mail): ${email.subject}`);
    return;
  }
  if (!isEmailConfigured()) {
    if (isProduction) {
      throw new Error("Email is not configured: set SMTP_USER and SMTP_PASSWORD.");
    }
    console.log(
      `\n──── EMAIL (not sent: SMTP not configured) ────\nTo: ${email.to}\nSubject: ${email.subject}\n\n${email.text}\n───────────────────────────────────────────────\n`
    );
    return;
  }

  await getTransporter().sendMail({
    from: process.env.EMAIL_FROM || `CampusCycle <${process.env.SMTP_USER}>`,
    to: email.to,
    subject: email.subject,
    html: email.html,
    text: email.text,
  });
}
