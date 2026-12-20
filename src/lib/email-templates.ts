import "server-only";

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** Simple, email-client-safe layout (tables + inline styles). */
function layout({ heading, body, ctaLabel, ctaUrl, footnote }: {
  heading: string;
  body: string;
  ctaLabel: string;
  ctaUrl: string;
  footnote: string;
}) {
  return `<!doctype html>
<html><body style="margin:0;background:#faf9f6;font-family:Arial,Helvetica,sans-serif;color:#121613">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#faf9f6;padding:32px 16px">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:1px solid #e3e1d9;border-radius:12px">
<tr><td style="padding:28px 32px 0">
<span style="font-size:18px;font-weight:bold;color:#121613">Campus<span style="color:#146c46">Cycle</span></span>
</td></tr>
<tr><td style="padding:24px 32px 8px">
<h1 style="margin:0 0 12px;font-size:20px;line-height:1.3">${heading}</h1>
<p style="margin:0;font-size:15px;line-height:1.6;color:#3d443e">${body}</p>
</td></tr>
<tr><td style="padding:20px 32px">
<a href="${ctaUrl}" style="display:inline-block;background:#146c46;color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 22px;border-radius:8px">${ctaLabel}</a>
</td></tr>
<tr><td style="padding:0 32px 28px">
<p style="margin:0;font-size:13px;line-height:1.6;color:#5c635d">${footnote}</p>
<p style="margin:12px 0 0;font-size:12px;line-height:1.6;color:#5c635d;word-break:break-all">If the button doesn't work, copy this link into your browser:<br>${ctaUrl}</p>
</td></tr>
</table>
<p style="font-size:12px;color:#5c635d;margin:16px 0 0">CampusCycle — an independent student marketplace for LASU Ojo campus students. Not affiliated with Lagos State University.</p>
</td></tr></table>
</body></html>`;
}

export function verificationEmail(name: string, url: string) {
  const first = escapeHtml(name.split(" ")[0] || "there");
  return {
    subject: "Confirm your CampusCycle email",
    html: layout({
      heading: `Welcome to CampusCycle, ${first}`,
      body: "Please confirm your email address to start buying and selling with other LASU students.",
      ctaLabel: "Confirm email",
      ctaUrl: url,
      footnote: "This link expires in 24 hours. If you didn't create an account, you can ignore this email.",
    }),
    text: `Welcome to CampusCycle, ${name}.\n\nConfirm your email: ${url}\n\nThis link expires in 24 hours. If you didn't create an account, ignore this email.`,
  };
}

export function resetPasswordEmail(name: string, url: string) {
  const first = escapeHtml(name.split(" ")[0] || "there");
  return {
    subject: "Reset your CampusCycle password",
    html: layout({
      heading: `Reset your password, ${first}`,
      body: "We received a request to reset your CampusCycle password. Click below to choose a new one.",
      ctaLabel: "Choose a new password",
      ctaUrl: url,
      footnote: "This link expires in 1 hour. If you didn't ask for a reset, ignore this email — your password won't change.",
    }),
    text: `Reset your CampusCycle password: ${url}\n\nThis link expires in 1 hour. If you didn't ask for this, ignore this email.`,
  };
}

export function resetPinEmail(name: string, url: string) {
  const first = escapeHtml(name.split(" ")[0] || "there");
  return {
    subject: "Reset your CampusCycle transaction PIN",
    html: layout({
      heading: `Reset your transaction PIN, ${first}`,
      body: "We received a request to reset the PIN you use to pay and withdraw on CampusCycle. Click below to choose a new PIN.",
      ctaLabel: "Choose a new PIN",
      ctaUrl: url,
      footnote: "This link expires in 30 minutes and works once. If you didn't ask for this, ignore this email and consider changing your password — your PIN won't change.",
    }),
    text: `Reset your CampusCycle transaction PIN: ${url}\n\nThis link expires in 30 minutes and works once. If you didn't ask for this, ignore this email.`,
  };
}
