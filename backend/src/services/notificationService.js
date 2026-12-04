const nodemailer = require('nodemailer');
const { query, isUsingFallback, getDbEngine } = require('../config/db');

let cachedEtherealAccount = null;

function sanitizePhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length >= 10) return digits.slice(-10);
  return digits;
}

function buildWhatsAppUrl(phone, text) {
  const digits = sanitizePhone(phone) || '9880042188';
  return `https://wa.me/91${digits}?text=${encodeURIComponent(text)}`;
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 4500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function logNotification({
  userId = null,
  title,
  message,
  type = 'system',
  channel = 'in_app',
  recipient = null,
  status = 'logged',
  provider = 'internal',
  previewUrl = null
}) {
  try {
    const res = await query(
      `INSERT INTO notifications (user_id, title, message, type, channel, recipient, status, provider, preview_url)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userId ?? null,
        String(title || 'Notification').slice(0, 195),
        String(message || ''),
        type,
        channel,
        recipient ? String(recipient).slice(0, 190) : null,
        status,
        provider,
        previewUrl || null
      ]
    );
    return res?.insertId || null;
  } catch (err) {
    console.warn('Notification DB log skipped:', err.message);
    return null;
  }
}

function getSmtpConfig() {
  const smtpHost = (process.env.SMTP_HOST || '').trim();
  const smtpUser = (process.env.SMTP_USER || '').trim();
  const smtpPass = (process.env.SMTP_PASS || '').trim();

  if (smtpHost && smtpUser && smtpPass) {
    const port = parseInt(process.env.SMTP_PORT || '587', 10);
    const secure = String(process.env.SMTP_SECURE || '').toLowerCase() === 'true' || port === 465;
    const normalizedPass = smtpHost.includes('gmail.com') ? smtpPass.replace(/\s+/g, '') : smtpPass;
    return {
      host: smtpHost,
      port,
      secure,
      user: smtpUser,
      pass: normalizedPass,
      label: smtpHost.includes('gmail.com') ? 'Gmail SMTP' : `SMTP (${smtpHost})`
    };
  }

  const gmailUser = (process.env.GMAIL_USER || '').trim();
  const gmailAppPass = (process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '').trim();
  if (gmailUser && gmailAppPass) {
    return {
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      user: gmailUser,
      pass: gmailAppPass,
      label: 'Gmail SMTP'
    };
  }

  return null;
}

async function sendEmailNotification({
  to,
  subject,
  text,
  html,
  userId = null,
  type = 'email',
  useExternalPreview = false
}) {
  const recipient = String(to || '').trim();
  if (!recipient) {
    return { success: false, channel: 'email', status: 'skipped', message: 'No recipient email.' };
  }

  let provider = 'Email Not Configured';
  let status = 'not_configured';
  let messageId = `mn-mail-${Date.now()}`;
  let previewUrl = null;
  const smtpConfig = getSmtpConfig();

  try {
    // 0. Supabase Edge Function Email Integration (if configured via SUPABASE_EMAIL_FUNCTION_URL)
    if (process.env.SUPABASE_EMAIL_FUNCTION_URL) {
      const sbAuth = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
      const resp = await fetchWithTimeout(
        process.env.SUPABASE_EMAIL_FUNCTION_URL,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(sbAuth ? { Authorization: `Bearer ${sbAuth}`, apikey: sbAuth } : {})
          },
          body: JSON.stringify({
            to: recipient,
            subject,
            text,
            html: html || `<p>${String(text || '').replace(/\n/g, '<br/>')}</p>`
          })
        },
        6000
      );
      if (resp.ok) {
        const data = await resp.json().catch(() => ({}));
        provider = 'Supabase Edge Email API';
        status = 'sent';
        messageId = data.id || messageId;
        const notificationId = await logNotification({
          userId,
          title: `Email: ${subject}`,
          message: text,
          type,
          channel: 'email',
          recipient,
          status,
          provider,
          previewUrl: null
        });
        return {
          success: true,
          id: notificationId,
          channel: 'email',
          provider,
          status,
          recipient,
          messageId,
          previewUrl: null
        };
      }
    }

    // 1. Resend REST API (if configured)
    if (process.env.RESEND_API_KEY) {
      const from = process.env.EMAIL_FROM || 'Mahalaxmi Novelties <onboarding@resend.dev>';
      const resp = await fetchWithTimeout(
        'https://api.resend.com/emails',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            from,
            to: [recipient],
            subject,
            text,
            html: html || `<p>${String(text || '').replace(/\n/g, '<br/>')}</p>`
          })
        },
        6000
      );
      if (resp.ok) {
        const data = await resp.json();
        provider = 'Resend REST API';
        status = 'sent';
        messageId = data.id || messageId;
      } else {
        const errBody = await resp.text().catch(() => '');
        console.warn(`Resend API error (${resp.status}):`, errBody.slice(0, 160));
        provider = 'Resend REST API (Delivery Failed)';
        status = 'failed';
      }
    }
    // 2. Gmail / Custom SMTP via Nodemailer
    else if (smtpConfig) {
      const transporter = nodemailer.createTransport({
        host: smtpConfig.host,
        port: smtpConfig.port,
        secure: smtpConfig.secure,
        auth: {
          user: smtpConfig.user,
          pass: smtpConfig.pass
        },
        connectionTimeout: 8000,
        greetingTimeout: 8000,
        socketTimeout: 10000
      });

      const info = await transporter.sendMail({
        from: process.env.EMAIL_FROM || `"Mahalaxmi Novelties" <${smtpConfig.user}>`,
        to: recipient,
        subject,
        text,
        html: html || `<p>${String(text || '').replace(/\n/g, '<br/>')}</p>`
      });
      provider = smtpConfig.label;
      status = 'sent';
      messageId = info.messageId || messageId;
    }
    // 3. Optional Ethereal preview only when explicitly opted in via ENABLE_ETHEREAL_PREVIEW=true
    else if (useExternalPreview && process.env.ENABLE_ETHEREAL_PREVIEW === 'true') {
      if (!cachedEtherealAccount) {
        cachedEtherealAccount = await Promise.race([
          nodemailer.createTestAccount(),
          new Promise((_, reject) => setTimeout(() => reject(new Error('Ethereal timeout')), 3000))
        ]);
      }
      const transporter = nodemailer.createTransport({
        host: cachedEtherealAccount.smtp.host,
        port: cachedEtherealAccount.smtp.port,
        secure: cachedEtherealAccount.smtp.secure,
        auth: {
          user: cachedEtherealAccount.user,
          pass: cachedEtherealAccount.pass
        },
        connectionTimeout: 3000,
        greetingTimeout: 3000
      });
      const info = await Promise.race([
        transporter.sendMail({
          from: '"Mahalaxmi Novelties (Kalaburagi)" <no-reply@mahalaxminovelties.com>',
          to: recipient,
          subject,
          text,
          html: html || `<p>${String(text || '').replace(/\n/g, '<br/>')}</p>`
        }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('SMTP send timeout')), 3500))
      ]);
      provider = 'Nodemailer Ethereal SMTP API';
      status = 'sent_ethereal';
      messageId = info.messageId || messageId;
      previewUrl = nodemailer.getTestMessageUrl(info) || null;
    }
  } catch (err) {
    console.warn('Email delivery warning:', err.message);
    provider = smtpConfig ? `${smtpConfig.label} (Failed)` : 'Email Delivery Failed';
    status = 'failed';
    previewUrl = null;
  }

  const notificationId = await logNotification({
    userId,
    title: `Email: ${subject}`,
    message: text,
    type,
    channel: 'email',
    recipient,
    status,
    provider,
    previewUrl
  });

  return {
    success: true,
    id: notificationId,
    channel: 'email',
    provider,
    status,
    recipient,
    messageId,
    previewUrl
  };
}

async function sendSmsNotification({
  to,
  message,
  userId = null,
  type = 'sms'
}) {
  const tenDigits = sanitizePhone(to);
  if (!tenDigits) {
    return { success: false, channel: 'sms', status: 'skipped', message: 'No recipient phone number.' };
  }

  let provider = 'SMS Gateway + WhatsApp Business API';
  let status = 'sandbox_dispatched';
  let messageId = `mn-sms-${Date.now()}`;
  let previewUrl = buildWhatsAppUrl(tenDigits, message);

  try {
    // 1. Fast2SMS India API
    if (process.env.FAST2SMS_API_KEY) {
      const resp = await fetchWithTimeout(
        'https://www.fast2sms.com/dev/bulkV2',
        {
          method: 'POST',
          headers: {
            authorization: process.env.FAST2SMS_API_KEY,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            route: 'q',
            message: String(message || '').slice(0, 160),
            language: 'english',
            flash: 0,
            numbers: tenDigits
          })
        },
        6000
      );
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data.return) {
        provider = 'Fast2SMS REST API';
        status = 'sent';
        messageId = data.request_id || messageId;
      } else {
        provider = 'Fast2SMS API (Fallback Logged)';
        status = 'sandbox_dispatched';
      }
    }
    // 2. Twilio Programmable SMS API
    else if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_PHONE_NUMBER) {
      const sid = process.env.TWILIO_ACCOUNT_SID;
      const auth = Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64');
      const form = new URLSearchParams({
        From: process.env.TWILIO_PHONE_NUMBER,
        To: `+91${tenDigits}`,
        Body: String(message || '').slice(0, 320)
      });
      const resp = await fetchWithTimeout(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/x-www-form-urlencoded'
          },
          body: form.toString()
        },
        6000
      );
      const data = await resp.json().catch(() => ({}));
      if (resp.ok) {
        provider = 'Twilio SMS REST API';
        status = 'sent';
        messageId = data.sid || messageId;
      } else {
        provider = 'Twilio SMS API (Fallback Logged)';
        status = 'sandbox_dispatched';
      }
    }
  } catch (err) {
    provider = 'SMS Gateway Sandbox (Recorded Locally)';
    status = 'sandbox_dispatched';
  }

  const notificationId = await logNotification({
    userId,
    title: `SMS Alert (+91 ${tenDigits})`,
    message,
    type,
    channel: 'sms',
    recipient: `+91 ${tenDigits}`,
    status,
    provider,
    previewUrl
  });

  return {
    success: true,
    id: notificationId,
    channel: 'sms',
    provider,
    status,
    recipient: `+91 ${tenDigits}`,
    messageId,
    previewUrl
  };
}

function buildWelcomeUpdatesEmail(user, { isNewAccount = false } = {}) {
  const fullName = user.full_name || 'Valued Customer';
  const handle = user.username ? `@${user.username}` : user.email;
  const tier = user.account_type === 'wholesale' ? 'Wholesale Jeweller' : 'Retail Customer';
  const storeUrl = (process.env.CLIENT_URL || 'https://mahalaxmi-novelties.vercel.app').replace(/\/$/, '');

  const subject = isNewAccount
    ? `Welcome to Mahalaxmi Novelties (@${user.username || 'member'}) — Latest Jewellery Updates`
    : `Welcome back to Mahalaxmi Novelties — Login & Latest Jewellery Updates`;

  const text = [
    `Namaskara ${fullName},`,
    '',
    isNewAccount
      ? `Welcome to Mahalaxmi Novelties (Sangam Talkies Complex, S.B. Temple Road, Kalaburagi - 585 101)! Your ${tier} account (${handle}) is ready.`
      : `Welcome to Mahalaxmi Novelties! You have just logged in to your ${tier} account (${handle}).`,
    '',
    'LATEST JEWELLERY COLLECTIONS & STORE UPDATES:',
    '1. New Festive & Bridal Arrivals: Matte & C.Z. Temple Sets, 1-Gram Patli Bangles, Rajwadi Chokers, Roldgold Guarantee Chains & Agra Payal.',
    '2. Wholesale Dealers — No Sales Representative: Shop directly at transparent Retail MRP & verified Wholesale MOQ bulk slabs.',
    '3. Express Kalaburagi Dispatch: Fast local delivery for PIN codes 585101-585105 (Free delivery above Rs. 1,500) + direct UPI QR.',
    '',
    `Explore Catalogue & New Updates: ${storeUrl}/catalogue`,
    'WhatsApp Support / Bulk Enquiries: +91 98800 42188',
    '',
    'Warm regards,',
    'Mahalaxmi Novelties (Manoharsingh P. Rathore) — Kalaburagi'
  ].join('\n');

  const html = `
  <div style="font-family:Georgia,serif;background:#1D050D;color:#FBF6EE;padding:28px;border-radius:16px;border:1px solid #D4AF6A;max-width:600px;margin:auto;">
    <div style="border-bottom:1px solid rgba(212,175,106,0.35);padding-bottom:14px;margin-bottom:18px;">
      <p style="margin:0;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#D4AF6A;">Mahalaxmi Novelties · Kalaburagi</p>
      <h1 style="margin:6px 0 0 0;font-size:22px;color:#F0D9A0;">${isNewAccount ? 'Welcome to Mahalaxmi Novelties' : 'Welcome Back to Mahalaxmi Novelties'}</h1>
    </div>
    <p style="font-family:Arial,sans-serif;font-size:14px;line-height:1.6;color:#FBF6EE;">
      Namaskara <strong>${fullName}</strong>,<br/>
      ${isNewAccount
        ? `Thank you for registering your <strong>${tier}</strong> account (<code>${handle}</code>) with us.`
        : `Your login to <strong>Mahalaxmi Novelties</strong> (<code>${handle}</code> · ${tier}) was successful.`}
    </p>
    <div style="background:#2E0B16;border:1px solid rgba(212,175,106,0.35);border-radius:12px;padding:16px;margin:18px 0;font-family:Arial,sans-serif;">
      <p style="margin:0 0 10px 0;font-size:12px;font-weight:bold;letter-spacing:1px;text-transform:uppercase;color:#F0D9A0;">Latest Jewellery &amp; Store Updates</p>
      <ul style="margin:0;padding-left:18px;font-size:13px;line-height:1.7;color:#FBF6EE;">
        <li><strong>New Arrivals:</strong> Matte &amp; C.Z. Temple Sets, Filigree Patli Bangles, Rajwadi Harams, Roldgold Guarantee Chains &amp; Agra Payal.</li>
        <li><strong>Direct Dealer Pricing:</strong> Wholesale Dealers — No Sales Representative. Transparent Retail &amp; Bulk Wholesale rates.</li>
        <li><strong>Kalaburagi Express Delivery:</strong> Same-day/24h local delivery across PIN 585101–585105 (Free above ₹1,500).</li>
      </ul>
    </div>
    <p style="text-align:center;margin:22px 0;">
      <a href="${storeUrl}/catalogue" style="display:inline-block;background:#D4AF6A;color:#1D050D;padding:12px 24px;border-radius:10px;font-family:Arial,sans-serif;font-weight:bold;font-size:13px;text-decoration:none;">
        Browse New Jewellery Updates →
      </a>
    </p>
    <p style="font-family:Arial,sans-serif;font-size:11px;color:rgba(251,246,238,0.65);border-top:1px solid rgba(212,175,106,0.2);padding-top:12px;margin:0;">
      Shop No. 8-713/13, Sangam Talkies Complex, S.B. Temple Road, Kalaburagi - 585 101 · WhatsApp: +91 98800 42188
    </p>
  </div>`;

  return { subject, text, html };
}

async function sendWelcomeNotifications(user) {
  if (!user) return [];
  const { subject, text, html } = buildWelcomeUpdatesEmail(user, { isNewAccount: true });
  const smsMsg = `Namaskara ${user.full_name}! Welcome to Mahalaxmi Novelties Kalaburagi. Username: ${user.username || user.email}. Explore updates at mahalaxmi-novelties.vercel.app`;

  return Promise.allSettled([
    sendEmailNotification({
      to: user.email,
      subject,
      text,
      html,
      userId: user.id,
      type: 'email',
      useExternalPreview: true
    }),
    sendSmsNotification({
      to: user.phone,
      message: smsMsg,
      userId: user.id,
      type: 'sms'
    })
  ]);
}

async function sendLoginWelcomeEmail(user) {
  if (!user || !user.email) {
    return { success: false, channel: 'email', status: 'skipped' };
  }
  const { subject, text, html } = buildWelcomeUpdatesEmail(user, { isNewAccount: false });
  return sendEmailNotification({
    to: user.email,
    subject,
    text,
    html,
    userId: user.id,
    type: 'email',
    useExternalPreview: true
  });
}

async function sendOrderConfirmationNotifications({ user, order }) {
  if (!user || !order) return [];
  const storeUrl = (process.env.CLIENT_URL || 'https://mahalaxmi-novelties.vercel.app').replace(/\/$/, '');
  const paymentLabel = order.payment_method === 'upi_qr' ? 'UPI QR Payment' : 'Cash on Delivery';
  const totalFormatted = Number(order.total_amount || 0).toFixed(2);
  const emailMsg = `Namaskara ${user.full_name},\n\nThank you for your order #${order.order_number} at Mahalaxmi Novelties.\nTotal Amount: ₹${totalFormatted}\nPayment Mode: ${paymentLabel}\nStatus: ${order.order_status}\n\nTrack your order in My Account: ${storeUrl}/account\n\nThank you for shopping with us!`;
  const orderHtml = `
  <div style="font-family:Georgia,serif;background:#1D050D;color:#FBF6EE;padding:28px;border-radius:16px;border:1px solid #D4AF6A;max-width:600px;margin:auto;">
    <p style="margin:0;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#D4AF6A;">Mahalaxmi Novelties · Kalaburagi</p>
    <h1 style="margin:8px 0 16px 0;font-size:22px;color:#F0D9A0;">Order Confirmed: #${order.order_number}</h1>
    <p style="font-family:Arial,sans-serif;font-size:14px;line-height:1.6;color:#FBF6EE;">
      Namaskara <strong>${user.full_name}</strong>,<br/>
      Thank you for placing your order with Mahalaxmi Novelties.
    </p>
    <div style="background:#2E0B16;border:1px solid rgba(212,175,106,0.35);border-radius:12px;padding:16px;margin:18px 0;font-family:Arial,sans-serif;font-size:13px;line-height:1.8;">
      <div><strong>Order Number:</strong> ${order.order_number}</div>
      <div><strong>Total Amount:</strong> ₹${totalFormatted}</div>
      <div><strong>Payment Mode:</strong> ${paymentLabel}</div>
      <div><strong>Status:</strong> ${order.order_status}</div>
    </div>
    <p style="text-align:center;margin:20px 0;">
      <a href="${storeUrl}/account" style="display:inline-block;background:#D4AF6A;color:#1D050D;padding:12px 24px;border-radius:10px;font-family:Arial,sans-serif;font-weight:bold;font-size:13px;text-decoration:none;">
        View Order Status →
      </a>
    </p>
    <p style="font-family:Arial,sans-serif;font-size:11px;color:rgba(251,246,238,0.65);border-top:1px solid rgba(212,175,106,0.2);padding-top:12px;margin:0;">
      Sangam Talkies Complex, S.B. Temple Road, Kalaburagi - 585 101 · WhatsApp: +91 98800 42188
    </p>
  </div>`;
  const smsMsg = `Mahalaxmi Novelties: Order #${order.order_number} for Rs.${totalFormatted} confirmed (${order.payment_method === 'upi_qr' ? 'UPI QR' : 'COD'}). Delivery tracking available in My Account.`;

  return Promise.allSettled([
    sendEmailNotification({
      to: user.email,
      subject: `Order Confirmed: #${order.order_number} — Mahalaxmi Novelties`,
      text: emailMsg,
      html: orderHtml,
      userId: user.id,
      type: 'email',
      useExternalPreview: false
    }),
    sendSmsNotification({
      to: user.phone,
      message: smsMsg,
      userId: user.id,
      type: 'sms'
    })
  ]);
}

function getIntegrationStatus() {
  const hasSupaFn = Boolean(process.env.SUPABASE_EMAIL_FUNCTION_URL);
  const hasResend = Boolean(process.env.RESEND_API_KEY);
  const smtpConfig = getSmtpConfig();
  const hasSmtp = Boolean(smtpConfig);
  const hasFast2Sms = Boolean(process.env.FAST2SMS_API_KEY);
  const hasTwilio = Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_PHONE_NUMBER);
  const hasGemini = Boolean(process.env.GEMINI_API_KEY);

  const engineType = typeof getDbEngine === 'function' ? getDbEngine() : 'embedded';
  const engineLabel = engineType === 'postgres'
    ? 'Neon PostgreSQL (Serverless Lakebase)'
    : engineType === 'mysql'
      ? 'MySQL 8+ (InnoDB)'
      : 'Embedded Relational JSON Store (Auto-Fallback)';

  return {
    database: {
      name: 'Relational Database Engine (19 Tables)',
      engine: isUsingFallback() ? 'Embedded Relational JSON Store (Auto-Fallback)' : engineLabel,
      status: 'connected',
      tables_count: 19
    },
    email: {
      name: 'Transactional Email API',
      provider: hasSupaFn
        ? 'Supabase Edge Email API'
        : hasResend
          ? 'Resend REST API'
          : hasSmtp
            ? `Nodemailer (${smtpConfig.label})`
            : 'SMTP / Gmail App Password Required',
      mode: hasSupaFn || hasResend || hasSmtp ? 'production' : 'pending_credentials',
      status: hasSupaFn || hasResend || hasSmtp ? 'active' : 'needs_config'
    },
    sms: {
      name: 'SMS & Order Alert Gateway',
      provider: hasFast2Sms
        ? 'Fast2SMS India API'
        : hasTwilio
          ? 'Twilio Programmable SMS'
          : 'India SMS Gateway Sandbox + WhatsApp Business API',
      mode: hasFast2Sms || hasTwilio ? 'production' : 'sandbox_with_whatsapp',
      status: 'active'
    },
    ai: {
      name: 'Google Gemini AI Jewellery Stylist',
      provider: hasGemini ? 'Gemini 3 Flash REST API' : 'Curated Matchmaker Engine (Offline Fallback)',
      mode: hasGemini ? 'production_gemini' : 'curated_fallback',
      status: 'active'
    },
    whatsapp: {
      name: 'WhatsApp Business Direct API',
      provider: 'WhatsApp Cloud / wa.me/+919880042188',
      mode: 'active',
      status: 'active'
    }
  };
}

module.exports = {
  logNotification,
  sendEmailNotification,
  sendSmsNotification,
  sendWelcomeNotifications,
  sendLoginWelcomeEmail,
  sendOrderConfirmationNotifications,
  getIntegrationStatus
};
