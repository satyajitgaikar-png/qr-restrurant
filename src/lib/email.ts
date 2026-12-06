export interface SendEmailInput {
  toEmail: string;
  toName?: string;
  subject: string;
  htmlContent: string;
  senderEmail?: string;
  senderName?: string;
}

export interface SendEmailResult {
  sent: boolean;
  messageId?: string;
  error?: string;
}

export async function sendBrevoEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey) {
    return { sent: false, error: "BREVO_API_KEY is not configured." };
  }

  const senderEmail =
    input.senderEmail || process.env.BREVO_SENDER_EMAIL || "concierge@glassplate.app";
  const senderName =
    input.senderName || process.env.BREVO_SENDER_NAME || "GlassPlate";

  try {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        "api-key": apiKey,
      },
      body: JSON.stringify({
        sender: { name: senderName, email: senderEmail },
        to: [{ email: input.toEmail, name: input.toName || input.toEmail }],
        subject: input.subject,
        htmlContent: input.htmlContent,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = (data as { message?: string }).message || `Brevo HTTP ${res.status}`;
      console.warn("Brevo email failed:", msg);
      return { sent: false, error: msg };
    }

    return {
      sent: true,
      messageId: (data as { messageId?: string }).messageId,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Network error calling Brevo";
    console.warn("Brevo email exception:", message);
    return { sent: false, error: message };
  }
}

export async function sendBrevoSms(input: {
  recipient: string;
  content: string;
}): Promise<SendEmailResult> {
  const apiKey = process.env.BREVO_API_KEY;
  const sender = process.env.BREVO_SMS_SENDER;
  if (!apiKey || !sender) {
    return { sent: false, error: "Brevo SMS sender is not configured." };
  }

  try {
    const res = await fetch("https://api.brevo.com/v3/transactionalSMS/sms", {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        "api-key": apiKey,
      },
      body: JSON.stringify({
        sender,
        recipient: input.recipient,
        content: input.content,
        type: "transactional",
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = (data as { message?: string }).message || `Brevo SMS HTTP ${res.status}`;
      return { sent: false, error: msg };
    }
    return {
      sent: true,
      messageId: String((data as { messageId?: string | number }).messageId || "sms_sent"),
    };
  } catch (err) {
    return { sent: false, error: err instanceof Error ? err.message : "SMS network error" };
  }
}
