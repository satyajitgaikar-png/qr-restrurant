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

export function formatE164Phone(raw: string, defaultCountryCode = process.env.DEFAULT_COUNTRY_CODE || "+91"): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("+")) {
    return "+" + trimmed.slice(1).replace(/\D/g, "");
  }
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length === 10) {
    const prefix = defaultCountryCode.startsWith("+") ? defaultCountryCode : `+${defaultCountryCode}`;
    return `${prefix}${digits}`;
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    const prefix = defaultCountryCode.startsWith("+") ? defaultCountryCode : `+${defaultCountryCode}`;
    return `${prefix}${digits.slice(1)}`;
  }
  return `+${digits}`;
}

export async function sendTwilioSms(input: {
  to: string;
  body: string;
}): Promise<SendEmailResult> {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_PHONE_NUMBER;
  if (!sid || !token || !from) {
    return {
      sent: false,
      error: "TWILIO_PHONE_NUMBER is not configured yet in Twilio Console / .env.",
    };
  }

  try {
    const authHeader = "Basic " + Buffer.from(`${sid}:${token}`).toString("base64");
    const form = new URLSearchParams({
      To: formatE164Phone(input.to),
      From: from.trim(),
      Body: input.body,
    });

    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: authHeader,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: form.toString(),
    });

    const data = (await res.json().catch(() => ({}))) as { sid?: string; message?: string };
    if (!res.ok) {
      const msg = data.message || `Twilio HTTP ${res.status}`;
      console.warn("Twilio SMS failed:", msg);
      return { sent: false, error: msg };
    }

    return { sent: true, messageId: data.sid };
  } catch (err) {
    return {
      sent: false,
      error: err instanceof Error ? err.message : "Twilio SMS network error",
    };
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
        recipient: formatE164Phone(input.recipient),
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

export async function sendSmsOtp(input: {
  recipient: string;
  content: string;
}): Promise<SendEmailResult> {
  if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_PHONE_NUMBER) {
    return sendTwilioSms({ to: input.recipient, body: input.content });
  }
  return sendBrevoSms(input);
}
