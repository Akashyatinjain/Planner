import { Resend } from "resend";
import { getAppOrigin } from "./app-url";
import { withAuthCallback } from "./auth-callback";

const emailApiKey = process.env.EMAIL_PROVIDER_API_KEY || process.env.RESEND_API_KEY;
const resend = emailApiKey ? new Resend(emailApiKey) : null;

export function isEmailConfigured() {
  return Boolean(resend);
}
const FROM_EMAIL = process.env.EMAIL_FROM || "TripCraft AI <noreply@tripcraft.ai>";

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function wrapEmailLayout(title, bodyHtml) {
  return `
  <div style="font-family: Inter, system-ui, -apple-system, sans-serif; background:#F8FAFC; padding:32px 16px; color:#0F172A;">
    <div style="max-width:560px; margin:0 auto; background:#FFFFFF; border:1px solid #E2E8F0; border-radius:16px; padding:32px;">
      <div style="margin-bottom:24px;">
        <span style="font-weight:700; font-size:20px; color:#047857;">TripCraft AI</span>
        <span style="font-size:12px; color:#64748B; margin-left:8px;">Dream. Plan. Explore.</span>
      </div>
      <h1 style="font-size:20px; margin:0 0 16px; color:#0F172A;">${escapeHtml(title)}</h1>
      ${bodyHtml}
      <hr style="border:none; border-top:1px solid #E2E8F0; margin:28px 0 16px;" />
      <p style="font-size:12px; color:#64748B; margin:0;">
        Sent by TripCraft AI. If you did not expect this email, you can safely ignore it.
      </p>
    </div>
  </div>`;
}

export async function sendEmail({ to, subject, html, text }) {
  if (!resend) {
    if (process.env.NODE_ENV === "production") return { ok: false, error: "Email service is not configured." };
    console.info(`[EMAIL_DEV_FALLBACK] To: ${to} | Subject: ${subject}`);
    return { ok: true, devFallback: true };
  }

  try {
    const result = await resend.emails.send({
      from: FROM_EMAIL,
      to,
      subject,
      html,
      text,
    });
    if (result?.error) {
      console.error("[RESEND_ERROR]", result.error);
      return { ok: false, error: result.error.message };
    }
    return { ok: true, id: result?.data?.id };
  } catch (err) {
    console.error("[EMAIL_SEND_FAILED]", err);
    return { ok: false, error: err.message };
  }
}

export async function sendVerificationEmail(email, name, token, callbackPath) {
  const verifyPath = `/verify-email?token=${encodeURIComponent(token)}`;
  const verifyUrl = new URL(withAuthCallback(verifyPath, callbackPath), getAppOrigin()).href;
  const htmlUrl = escapeHtml(verifyUrl);
  const html = wrapEmailLayout(
    "Verify your email address",
    `
    <p style="font-size:15px; line-height:1.6; color:#334155;">Hi ${escapeHtml(name || "Traveller")},</p>
    <p style="font-size:15px; line-height:1.6; color:#334155;">
      Welcome to TripCraft AI! Confirm your email address to activate your account and start building personalized itineraries.
    </p>
    <p style="margin:24px 0;">
      <a href="${htmlUrl}" style="display:inline-block; background:#047857; color:#FFFFFF; text-decoration:none; padding:12px 24px; border-radius:8px; font-weight:600; font-size:14px;">
        Verify Email Address
      </a>
    </p>
    <p style="font-size:12px; color:#64748B; word-break:break-all;">Or copy this link: ${htmlUrl}</p>
    `
  );
  return sendEmail({
    to: email,
    subject: "Verify your TripCraft AI email",
    html,
    text: `Verify your TripCraft AI email: ${verifyUrl}`,
  });
}

export async function sendPasswordResetEmail(email, name, token) {
  const resetUrl = new URL(`/reset-password?token=${encodeURIComponent(token)}`, getAppOrigin()).href;
  const html = wrapEmailLayout(
    "Reset your password",
    `
    <p style="font-size:15px; line-height:1.6; color:#334155;">Hi ${escapeHtml(name || "Traveller")},</p>
    <p style="font-size:15px; line-height:1.6; color:#334155;">
      We received a request to reset your TripCraft AI password. This link expires in 1 hour.
    </p>
    <p style="margin:24px 0;">
      <a href="${resetUrl}" style="display:inline-block; background:#047857; color:#FFFFFF; text-decoration:none; padding:12px 24px; border-radius:8px; font-weight:600; font-size:14px;">
        Reset Password
      </a>
    </p>
    <p style="font-size:12px; color:#64748B; word-break:break-all;">Or copy this link: ${resetUrl}</p>
    `
  );
  return sendEmail({
    to: email,
    subject: "Reset your TripCraft AI password",
    html,
    text: `Reset your TripCraft AI password: ${resetUrl}`,
  });
}

export async function sendTripInvitationEmail({ to, inviterName, tripTitle, role, inviteUrl }) {
  const html = wrapEmailLayout(
    `You're invited to collaborate on "${tripTitle}"`,
    `
    <p style="font-size:15px; line-height:1.6; color:#334155;">
      <strong>${escapeHtml(inviterName)}</strong> invited you to join the trip <strong>${escapeHtml(tripTitle)}</strong> as a <strong>${escapeHtml(role)}</strong>.
    </p>
    <p style="margin:24px 0;">
      <a href="${inviteUrl}" style="display:inline-block; background:#047857; color:#FFFFFF; text-decoration:none; padding:12px 24px; border-radius:8px; font-weight:600; font-size:14px;">
        View Invitation
      </a>
    </p>
    <p style="font-size:12px; color:#64748B; word-break:break-all;">Invitation link: ${inviteUrl}</p>
    `
  );
  return sendEmail({
    to,
    subject: `${inviterName} invited you to plan "${tripTitle}" on TripCraft AI`,
    html,
    text: `${inviterName} invited you to "${tripTitle}": ${inviteUrl}`,
  });
}
