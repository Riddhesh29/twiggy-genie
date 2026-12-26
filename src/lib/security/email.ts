import nodemailer from "nodemailer";
import { APP_CONFIG } from "@/lib/config";

export function isSmtpConfigured(): boolean {
  const { host, port, from } = APP_CONFIG.smtp;
  return Boolean(host && from && Number.isFinite(port) && port > 0);
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Sends a customer email verification link over configured SMTP.
 * Never logs credentials, raw tokens, or verification URLs.
 */
export async function sendVerificationEmail(params: {
  to: string;
  name: string;
  verificationUrl: string;
  expiresHours: number;
}): Promise<{ configured: boolean; sent: boolean }> {
  if (!isSmtpConfigured()) {
    return { configured: false, sent: false };
  }

  const { host, port, secure, user, password, from } = APP_CONFIG.smtp;
  const transport = nodemailer.createTransport({
    host,
    port,
    secure: secure || port === 465,
    ...(user ? { auth: { user, pass: password } } : {})
  });

  const safeName = escapeHtml(params.name || "there");
  const safeUrl = escapeHtml(params.verificationUrl);

  const text = [
    `Hi ${params.name || "there"},`,
    "",
    "Please verify your email address to activate your Twiggy Genie account:",
    params.verificationUrl,
    "",
    `This link can only be used once and expires in ${params.expiresHours} hours.`,
    "If you did not create this account, you can safely ignore this email."
  ].join("\n");

  const html = `
    <div style="font-family: 'Instrument Sans', Arial, sans-serif; color: #1E293B; max-width: 560px; margin: 0 auto; padding: 24px; background: #FDF9F3; border-radius: 16px; border: 1px solid #E5DDD5;">
      <h2 style="margin: 0 0 12px; color: #AB2E07;">Verify your Twiggy Genie email</h2>
      <p style="margin: 0 0 16px; font-size: 14px; line-height: 20px;">Hi ${safeName},</p>
      <p style="margin: 0 0 20px; font-size: 14px; line-height: 20px;">
        Confirm your email address to finish creating your account and access ordering and order history.
      </p>
      <p style="margin: 0 0 20px;">
        <a href="${safeUrl}" style="display: inline-block; padding: 12px 24px; border-radius: 9999px; background: #AB2E07; color: #FFFFFF; text-decoration: none; font-weight: 600; font-size: 14px;">
          Verify email address
        </a>
      </p>
      <p style="margin: 0 0 8px; font-size: 12px; color: #475569;">
        This single-use link expires in ${params.expiresHours} hours. If you did not sign up, you can ignore this message.
      </p>
    </div>
  `.trim();

  await transport.sendMail({
    from,
    to: params.to,
    subject: "Verify your Twiggy Genie account",
    text,
    html
  });

  return { configured: true, sent: true };
}
