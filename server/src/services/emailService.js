const nodemailer = require('nodemailer');
const config = require('../config');
const { query } = require('../db/connection');

let cachedTransporter = null;

function isSmtpConfigured() {
  return Boolean(config.smtp.host && config.smtp.user && config.smtp.pass);
}

function isBrevoConfigured() {
  return Boolean(config.brevoApiKey);
}

function isResendConfigured() {
  return Boolean(config.resendApiKey);
}

function resolveEmailMode() {
  const preferred = (config.emailProvider || 'auto').toLowerCase();
  if (preferred === 'brevo') return isBrevoConfigured() ? 'brevo' : 'none';
  if (preferred === 'smtp') return isSmtpConfigured() ? 'smtp' : 'none';
  if (preferred === 'resend') return isResendConfigured() ? 'resend' : 'none';

  // Auto priority: Brevo HTTPS API (port 443, Render-safe) -> SMTP (e.g. Brevo SMTP) -> Resend
  if (isBrevoConfigured()) return 'brevo';
  if (isSmtpConfigured()) return 'smtp';
  if (isResendConfigured()) return 'resend';
  return 'none';
}

function isEmailConfigured() {
  return resolveEmailMode() !== 'none';
}

function getEmailProviderStatus() {
  const mode = resolveEmailMode();
  return { configured: mode !== 'none', mode };
}

function parseFromHeader(rawFrom) {
  const raw = String(rawFrom || '').trim();
  const match = raw.match(/^(.*?)\s*<([^>]+)>$/);
  if (match) {
    const name = match[1].trim().replace(/^["']|["']$/g, '');
    const email = match[2].trim();
    return name ? { name, email } : { email };
  }
  return { name: 'SprintIQ', email: raw || 'no-reply@sprintiq.local' };
}

function getTransporter() {
  if (!isSmtpConfigured()) return null;
  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.secure,
      auth: {
        user: config.smtp.user,
        pass: config.smtp.pass,
      },
    });
  }
  return cachedTransporter;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function maskPassword(value) {
  if (!value) return '••••••';
  return '•'.repeat(Math.min(10, Math.max(6, String(value).length)));
}

async function logEmailNotification({
  organizationId,
  recipientUserId = null,
  recipientEmail,
  projectId = null,
  emailType,
  subject,
  bodyMasked,
  status,
  errorMessage = '',
  metadata = {},
}) {
  try {
    await query(
      `INSERT INTO email_notifications (
         organization_id, recipient_user_id, recipient_email, project_id,
         email_type, subject, body_masked, delivery_status, error_message, metadata_json
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        organizationId,
        recipientUserId,
        recipientEmail,
        projectId,
        emailType,
        subject,
        bodyMasked,
        status,
        errorMessage,
        JSON.stringify(metadata || {}),
      ]
    );
  } catch (err) {
    console.error('[Email Log Error]', err.message);
  }
}

async function deliverEmail({
  organizationId,
  recipientUserId = null,
  to,
  subject,
  text,
  html,
  bodyMasked,
  projectId = null,
  emailType = 'GENERAL',
  metadata = {},
}) {
  const mode = resolveEmailMode();
  let status = 'QUEUED_NO_SMTP';
  let errorMessage = '';

  if (mode === 'brevo') {
    try {
      const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': config.brevoApiKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          sender: parseFromHeader(config.smtp.from),
          to: [{ email: to }],
          subject,
          textContent: text,
          htmlContent: html,
        }),
      });
      if (!resp.ok) {
        const errBody = await resp.text().catch(() => '');
        throw new Error(`Brevo API HTTP ${resp.status}: ${errBody.slice(0, 200)}`);
      }
      status = 'SENT';
    } catch (err) {
      status = 'FAILED';
      errorMessage = err.message || 'Brevo API send failed';
      console.error(`[Email Send Failed - Brevo] to=${to} type=${emailType}: ${errorMessage}`);
    }
  } else if (mode === 'smtp') {
    const transporter = getTransporter();
    try {
      await transporter.sendMail({
        from: config.smtp.from,
        to,
        subject,
        text,
        html,
      });
      status = 'SENT';
    } catch (err) {
      status = 'FAILED';
      errorMessage = err.message || 'SMTP send failed';
      console.error(`[Email Send Failed - SMTP] to=${to} type=${emailType}: ${errorMessage}`);
    }
  } else if (mode === 'resend') {
    try {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${config.resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: config.smtp.from || 'SprintIQ <onboarding@resend.dev>',
          to: [to],
          subject,
          text,
          html,
        }),
      });
      if (!resp.ok) {
        const errBody = await resp.text().catch(() => '');
        throw new Error(`Resend HTTP ${resp.status}: ${errBody.slice(0, 200)}`);
      }
      status = 'SENT';
    } catch (err) {
      status = 'FAILED';
      errorMessage = err.message || 'Resend send failed';
      console.error(`[Email Send Failed - Resend] to=${to} type=${emailType}: ${errorMessage}`);
    }
  } else {
    console.info(
      `[Email Queued - no email provider configured] to=${to} | type=${emailType} | subject="${subject}"`
    );
  }

  await logEmailNotification({
    organizationId,
    recipientUserId,
    recipientEmail: to,
    projectId,
    emailType,
    subject,
    bodyMasked: bodyMasked || text,
    status,
    errorMessage,
    metadata,
  });

  return {
    to,
    emailType,
    status,
    error: errorMessage || undefined,
  };
}

function summarizeDispatch(results = []) {
  const provider = getEmailProviderStatus();
  return {
    smtpConfigured: provider.configured,
    emailMode: provider.mode,
    total: results.length,
    sent: results.filter((r) => r.status === 'SENT').length,
    queuedNoSmtp: results.filter((r) => r.status === 'QUEUED_NO_SMTP').length,
    failed: results.filter((r) => r.status === 'FAILED').length,
    recipients: results.map((r) => ({ to: r.to, status: r.status })),
  };
}

function wrapEmailLayout({ title, subtitle, innerHtml }) {
  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background:#F1E7E1; padding:32px 16px; color:#242321;">
      <div style="max-width:580px; margin:0 auto; background:#FCF8F4; border:1px solid #E9DCD5; border-radius:20px; overflow:hidden;">
        <div style="background:#111111; padding:24px 28px; color:#FFFFFF;">
          <div style="font-size:18px; font-weight:800; letter-spacing:-0.02em;">
            <span style="color:#F27645;">SprintIQ</span> · Secure Access Notification
          </div>
          <div style="font-size:13px; color:#B5AEA8; margin-top:4px;">${escapeHtml(subtitle || '')}</div>
        </div>
        <div style="padding:28px;">
          <h2 style="margin:0 0 12px; font-size:20px; color:#242321;">${escapeHtml(title)}</h2>
          ${innerHtml}
          <p style="margin:24px 0 0; font-size:12px; color:#89817B; border-top:1px solid #E9DCD5; padding-top:16px;">
            This email contains confidential organization credentials. Do not forward it outside your team.
          </p>
        </div>
      </div>
    </div>
  `;
}

/**
 * Send Product ID & Product Password to an employee when assigned to task(s) or sprint(s).
 */
async function sendProductAssignmentEmail({
  organizationId,
  organizationName = 'Your Organization',
  employee,
  project,
  accessPassword,
  tasks = [],
  reason = 'TASK_ASSIGNED',
}) {
  const loginUrl = `${config.appUrl}/login`;
  const isRotation = reason === 'PASSWORD_ROTATED';
  const subject = isRotation
    ? `[${project.code}] Updated Product Password for ${project.name}`
    : `[${project.code}] New Assignment: Product ID & Access Password`;

  const taskLines = tasks.map(
    (t) =>
      `- ${t.task_code}: ${t.title}${t.sprint_name ? ` (${t.sprint_name})` : ''}${
        t.due_date ? ` · Due ${t.due_date}` : ''
      }`
  );

  const taskListHtml =
    tasks.length > 0
      ? `<div style="margin:18px 0;">
           <div style="font-size:12px; font-weight:700; text-transform:uppercase; letter-spacing:0.05em; color:#89817B; margin-bottom:8px;">Assigned Sprint & Tasks</div>
           <ul style="margin:0; padding-left:18px; font-size:13px; line-height:1.7; color:#242321;">
             ${tasks
               .map(
                 (t) =>
                   `<li><strong>${escapeHtml(t.task_code)}</strong> — ${escapeHtml(t.title)}${
                     t.sprint_name ? ` <span style="color:#89817B;">(${escapeHtml(t.sprint_name)})</span>` : ''
                   }${t.due_date ? ` <span style="color:#E96335;">· Due ${escapeHtml(t.due_date)}</span>` : ''}</li>`
               )
               .join('')}
           </ul>
         </div>`
      : '';

  const intro = isRotation
    ? `Your Team Leader updated the product access password for <strong>${escapeHtml(project.name)}</strong>. Use these updated credentials to access and update your assigned task details.`
    : `You have been assigned to work on <strong>${escapeHtml(project.name)}</strong> in <strong>${escapeHtml(organizationName)}</strong>. Use the Product ID and Password below to unlock the product details and submit progress updates.`;

  const credBox = `
    <div style="background:#F6EFE9; border:1px solid #E9DCD5; border-radius:14px; padding:16px 20px; margin:18px 0;">
      <div style="font-size:11px; text-transform:uppercase; letter-spacing:0.06em; color:#89817B; font-weight:700; margin-bottom:10px;">Product Access Credentials</div>
      <div style="font-size:14px; margin-bottom:6px;">
        <span style="color:#89817B;">Product / Project ID:</span>
        <strong style="font-family:monospace; font-size:15px; color:#242321; margin-left:6px;">${escapeHtml(project.code)}</strong>
      </div>
      <div style="font-size:14px;">
        <span style="color:#89817B;">Product Password:</span>
        <strong style="font-family:monospace; font-size:15px; color:#E96335; margin-left:6px;">${escapeHtml(accessPassword)}</strong>
      </div>
    </div>
  `;

  const cta = `
    <div style="margin-top:20px;">
      <a href="${escapeHtml(loginUrl)}" style="display:inline-block; background:#F27645; color:#FFFFFF; text-decoration:none; font-weight:700; font-size:13px; padding:11px 22px; border-radius:999px;">
        Sign In &amp; Open Update Sheet
      </a>
    </div>
  `;

  const text = [
    `Hi ${employee.full_name},`,
    '',
    isRotation
      ? `The product access password for ${project.name} (${project.code}) has been updated.`
      : `You have been assigned to ${project.name} (${project.code}) in ${organizationName}.`,
    '',
    `Product / Project ID: ${project.code}`,
    `Product Password: ${accessPassword}`,
    ...(taskLines.length > 0 ? ['', 'Assigned Tasks:', ...taskLines] : []),
    '',
    `Sign in at ${loginUrl} and enter the Product ID & Password to view details and submit updates.`,
  ].join('\n');

  const bodyMasked = [
    `Hi ${employee.full_name},`,
    isRotation ? `Password rotated for ${project.name} (${project.code}).` : `Assigned to ${project.name} (${project.code}).`,
    `Product ID: ${project.code}`,
    `Product Password: ${maskPassword(accessPassword)}`,
    ...(taskLines.length > 0 ? ['Tasks:', ...taskLines] : []),
  ].join('\n');

  const html = wrapEmailLayout({
    title: isRotation ? 'Product Access Password Updated' : 'New Sprint / Task Assignment',
    subtitle: `${organizationName} · ${project.code}`,
    innerHtml: `
      <p style="font-size:14px; line-height:1.6; color:#55514D; margin:0 0 12px;">Hi <strong style="color:#242321;">${escapeHtml(employee.full_name)}</strong>,</p>
      <p style="font-size:14px; line-height:1.6; color:#55514D; margin:0;">${intro}</p>
      ${credBox}
      ${taskListHtml}
      ${cta}
    `,
  });

  return deliverEmail({
    organizationId,
    recipientUserId: employee.id,
    to: employee.email,
    subject,
    text,
    html,
    bodyMasked,
    projectId: project.id,
    emailType: reason,
    metadata: {
      projectCode: project.code,
      taskCodes: tasks.map((t) => t.task_code),
    },
  });
}

/**
 * Send welcome email with Organization Code & login details when a Company Head creates
 * Team Leads or Employees for their organization.
 */
async function sendOrganizationInviteEmail({
  organizationId,
  organizationName,
  orgCode,
  member,
  tempPassword,
}) {
  const loginUrl = `${config.appUrl}/login`;
  const roleLabel = member.role === 'TEAM_LEADER' ? 'Team Leader' : 'Employee';
  const subject = `Welcome to ${organizationName} on SprintIQ (${orgCode})`;

  const text = [
    `Hi ${member.full_name},`,
    '',
    `Your ${roleLabel} account has been created for ${organizationName} on SprintIQ.`,
    '',
    `Organization Code: ${orgCode}`,
    `Employee ID: ${member.employee_id}`,
    `Email: ${member.email}`,
    ...(tempPassword ? [`Temporary Password: ${tempPassword}`] : []),
    '',
    `Sign in at ${loginUrl} and please change your password after signing in.`,
  ].join('\n');

  const bodyMasked = [
    `Welcome ${member.full_name} (${roleLabel}) to ${organizationName}.`,
    `Org Code: ${orgCode} | Employee ID: ${member.employee_id}`,
    ...(tempPassword ? [`Temporary Password: ${maskPassword(tempPassword)}`] : []),
  ].join('\n');

  const html = wrapEmailLayout({
    title: `Welcome to ${organizationName}`,
    subtitle: `${roleLabel} Account Created`,
    innerHtml: `
      <p style="font-size:14px; line-height:1.6; color:#55514D; margin:0 0 12px;">Hi <strong style="color:#242321;">${escapeHtml(member.full_name)}</strong>,</p>
      <p style="font-size:14px; line-height:1.6; color:#55514D; margin:0;">Your <strong>${escapeHtml(roleLabel)}</strong> workspace in <strong>${escapeHtml(organizationName)}</strong> is ready.</p>
      <div style="background:#F6EFE9; border:1px solid #E9DCD5; border-radius:14px; padding:16px 20px; margin:18px 0; font-size:14px; line-height:1.8;">
        <div><span style="color:#89817B;">Organization Code:</span> <strong style="font-family:monospace; color:#242321;">${escapeHtml(orgCode)}</strong></div>
        <div><span style="color:#89817B;">Employee ID:</span> <strong style="font-family:monospace; color:#242321;">${escapeHtml(member.employee_id)}</strong></div>
        <div><span style="color:#89817B;">Work Email:</span> <strong>${escapeHtml(member.email)}</strong></div>
        ${tempPassword ? `<div><span style="color:#89817B;">Temporary Password:</span> <strong style="font-family:monospace; color:#E96335;">${escapeHtml(tempPassword)}</strong></div>` : ''}
      </div>
      <div style="margin-top:20px;">
        <a href="${escapeHtml(loginUrl)}" style="display:inline-block; background:#F27645; color:#FFFFFF; text-decoration:none; font-weight:700; font-size:13px; padding:11px 22px; border-radius:999px;">
          Sign In to SprintIQ
        </a>
      </div>
    `,
  });

  return deliverEmail({
    organizationId,
    recipientUserId: member.id,
    to: member.email,
    subject,
    text,
    html,
    bodyMasked,
    projectId: null,
    emailType: 'ORG_MEMBER_INVITE',
    metadata: { role: member.role, employeeId: member.employee_id },
  });
}

module.exports = {
  isSmtpConfigured,
  isBrevoConfigured,
  isResendConfigured,
  isEmailConfigured,
  getEmailProviderStatus,
  sendProductAssignmentEmail,
  sendOrganizationInviteEmail,
  summarizeDispatch,
  maskPassword,
  deliverEmail,
};
