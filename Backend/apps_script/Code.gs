function doPost(event) {
  try {
    const data = JSON.parse(event.postData.contents || '{}');
    const expectedSecret = PropertiesService.getScriptProperties().getProperty('APP_SCRIPT_SECRET');
    if (!expectedSecret || !data.secret || data.secret !== expectedSecret) {
      return jsonResponse({ success: false, error: 'Unauthorized request.' });
    }

    if (data.action === 'send_otp') {
      sendOtp(data);
    } else if (data.action === 'contact') {
      sendContact(data);
    } else if (data.action === 'api_key_alert') {
      sendApiKeyAlert(data);
    } else {
      return jsonResponse({ success: false, error: 'Unsupported action.' });
    }
    return jsonResponse({ success: true });
  } catch (error) {
    console.error(error);
    return jsonResponse({ success: false, error: 'Email delivery failed.' });
  }
}

function sendOtp(data) {
  const email = requireText(data.email, 'email', 254);
  const otp = requireText(data.otp, 'otp', 6);
  const name = escapeHtml(String(data.name || 'there').slice(0, 100));
  const isReset = data.purpose === 'password_reset';
  const subject = isReset ? 'Your KBTech password reset code' : 'Verify your KBTech account';
  const purposeText = isReset ? 'reset your password' : 'verify your email address';
  const body = 'Hello ' + (name || 'there') + ',\n\nYour KBTech (Kanan Biotech Private Limited) verification code is: ' + otp +
    '\n\nUse this code to ' + purposeText + '. It expires in 10 minutes. If you did not request this, you can ignore this email.';
  const htmlBody = '<p>Hello ' + (name || 'there') + ',</p><p>Your KBTech (Kanan Biotech Private Limited) verification code is:</p>' +
    '<p style="font-size:28px;font-weight:bold;letter-spacing:6px">' + otp + '</p>' +
    '<p>Use this code to ' + purposeText + '. It expires in 10 minutes. If you did not request this, you can ignore this email.</p>';
  MailApp.sendEmail({ to: email, subject: subject, body: body, htmlBody: htmlBody, name: 'KBTech' });
}

function sendContact(data) {
  const name = requireText(data.name, 'name', 100);
  const email = requireText(data.email, 'email', 254);
  const phone = String(data.phone || '').slice(0, 30);
  const topic = requireText(data.topic, 'topic', 100);
  const message = requireText(data.message, 'message', 3000);
  const adminEmail = requireText(data.admin_email, 'admin_email', 254);
  const safeName = escapeHtml(name);
  const safeEmail = escapeHtml(email);
  const safePhone = escapeHtml(phone || 'Not provided');
  const safeTopic = escapeHtml(topic);
  const safeMessage = escapeHtml(message).replace(/\r?\n/g, '<br>');
  const subject = '[KBTech Contact] ' + topic + ' - ' + name;

  MailApp.sendEmail({
    to: adminEmail,
    replyTo: email,
    subject: subject,
    body: 'New contact form submission\n\nName: ' + name + '\nEmail: ' + email +
      '\nPhone: ' + (phone || 'Not provided') + '\nTopic: ' + topic + '\n\n' + message,
    htmlBody: '<h2>New contact form submission</h2><p><b>Name:</b> ' + safeName +
      '<br><b>Email:</b> ' + safeEmail + '<br><b>Phone:</b> ' + safePhone +
      '<br><b>Topic:</b> ' + safeTopic + '</p><p>' + safeMessage + '</p>',
    name: 'KBTech Website'
  });

  MailApp.sendEmail({
    to: email,
    subject: 'We received your message - KBTech',
    body: 'Hello ' + name + ',\n\nThank you for contacting KBTech (Kanan Biotech Private Limited) about "' + topic +
      '". We have received your message and our team will follow up if a reply is needed.\n\nKBTech Team',
    htmlBody: '<p>Hello ' + safeName + ',</p><p>Thank you for contacting KBTech (Kanan Biotech Private Limited) about <b>' +
      safeTopic + '</b>. We have received your message and our team will follow up if a reply is needed.</p><p>KBTech Team</p>',
    name: 'KBTech'
  });
}

function sendApiKeyAlert(data) {
  const configuredAdmin = PropertiesService.getScriptProperties().getProperty('ADMIN_EMAIL');
  const adminEmail = requireText(data.admin_email || configuredAdmin, 'admin_email', 254);
  const severity = String(data.severity || 'CRITICAL').toUpperCase() === 'WARNING' ? 'WARNING' : 'CRITICAL';
  const alertType = String(data.alert_type || 'all_keys_expired').slice(0, 50);
  const serviceName = String(data.service_name || 'KBTech RAG AI Server').slice(0, 150);
  const serverUrl = String(data.server_url || 'Not provided').slice(0, 500);
  const apiEndpoint = String(data.api_endpoint || 'Gemini API').slice(0, 200);
  const activeKey = String(data.active_key || 'None').slice(0, 100);
  const totalKeys = Number(data.total_keys || 0);
  const failedList = Array.isArray(data.failed_keys)
    ? data.failed_keys.map(function (k) { return String(k).slice(0, 60); }).join(', ')
    : String(data.failed_keys || 'None').slice(0, 300);
  const errorSummary = String(data.error_summary || 'API key expired or quota exhausted.').slice(0, 1000);
  const timestamp = String(data.timestamp || new Date().toISOString()).slice(0, 64);

  const isCritical = severity === 'CRITICAL' || alertType === 'all_keys_expired';
  const subject = isCritical
    ? '[URGENT - CRITICAL] KBTech Gemini API Keys Expired - Fix Immediately'
    : '[WARNING] KBTech Running on Last Gemini API Key - Replace Soon';

  const statusHeadline = isCritical
    ? 'All configured Gemini API keys have expired or failed. The AI assistant is currently down until you update them.'
    : 'Previous Gemini API keys have failed or expired. The server has automatically switched to the LAST remaining API key.';

  const safeService = escapeHtml(serviceName);
  const safeServerUrl = escapeHtml(serverUrl);
  const safeEndpoint = escapeHtml(apiEndpoint);
  const safeFailed = escapeHtml(failedList || 'None');
  const safeActive = escapeHtml(activeKey);
  const safeError = escapeHtml(errorSummary).replace(/\r?\n/g, '<br>');
  const safeTimestamp = escapeHtml(timestamp);
  const badgeColor = isCritical ? '#dc2626' : '#d97706';
  const isHttpUrl = /^https?:\/\//i.test(serverUrl);
  const serverLinkHtml = isHttpUrl
    ? '<a href="' + safeServerUrl + '" target="_blank" rel="noopener noreferrer">' + safeServerUrl + '</a>'
    : safeServerUrl;

  const body =
    '[' + severity + '] ' + serviceName + '\n\n' +
    statusHeadline + '\n\n' +
    'Server Link: ' + serverUrl + '\n' +
    'API Endpoint: ' + apiEndpoint + '\n' +
    'Total Configured Keys: ' + totalKeys + '\n' +
    'Failed / Expired Keys: ' + (failedList || 'None') + '\n' +
    'Currently Active Key: ' + activeKey + '\n' +
    'Time (UTC): ' + timestamp + '\n\n' +
    'Error Details:\n' + errorSummary + '\n\n' +
    'Action Required: Please replace or renew the expired Gemini API keys in your server environment settings immediately.';

  const htmlBody =
    '<div style="font-family:Arial,sans-serif;max-width:640px;margin:0 auto;border:1px solid #e5e7eb;border-radius:10px;overflow:hidden;">' +
    '<div style="background:' + badgeColor + ';color:#ffffff;padding:16px 20px;">' +
    '<h2 style="margin:0;font-size:18px;">[' + escapeHtml(severity) + '] ' + safeService + '</h2>' +
    '</div>' +
    '<div style="padding:20px;color:#111827;line-height:1.5;">' +
    '<p style="margin-top:0;font-weight:bold;">' + escapeHtml(statusHeadline) + '</p>' +
    '<table style="width:100%;border-collapse:collapse;font-size:14px;margin:16px 0;">' +
    '<tr><td style="padding:8px;border:1px solid #e5e7eb;background:#f9fafb;font-weight:bold;width:36%;">Server Link</td>' +
    '<td style="padding:8px;border:1px solid #e5e7eb;">' + serverLinkHtml + '</td></tr>' +
    '<tr><td style="padding:8px;border:1px solid #e5e7eb;background:#f9fafb;font-weight:bold;">API Endpoint</td>' +
    '<td style="padding:8px;border:1px solid #e5e7eb;">' + safeEndpoint + '</td></tr>' +
    '<tr><td style="padding:8px;border:1px solid #e5e7eb;background:#f9fafb;font-weight:bold;">Total Keys</td>' +
    '<td style="padding:8px;border:1px solid #e5e7eb;">' + escapeHtml(String(totalKeys)) + '</td></tr>' +
    '<tr><td style="padding:8px;border:1px solid #e5e7eb;background:#f9fafb;font-weight:bold;">Failed / Expired Keys</td>' +
    '<td style="padding:8px;border:1px solid #e5e7eb;color:#b91c1c;">' + safeFailed + '</td></tr>' +
    '<tr><td style="padding:8px;border:1px solid #e5e7eb;background:#f9fafb;font-weight:bold;">Currently Active Key</td>' +
    '<td style="padding:8px;border:1px solid #e5e7eb;">' + safeActive + '</td></tr>' +
    '<tr><td style="padding:8px;border:1px solid #e5e7eb;background:#f9fafb;font-weight:bold;">Time (UTC)</td>' +
    '<td style="padding:8px;border:1px solid #e5e7eb;">' + safeTimestamp + '</td></tr>' +
    '</table>' +
    '<div style="background:#fef2f2;border:1px solid #fecaca;border-radius:6px;padding:12px;font-size:13px;">' +
    '<b>Error Details:</b><br>' + safeError +
    '</div>' +
    '<p style="margin-top:16px;font-weight:bold;color:' + badgeColor + ';">' +
    'Action Required: Please replace or renew the expired Gemini API keys in your server environment settings immediately.' +
    '</p>' +
    '</div></div>';

  MailApp.sendEmail({
    to: adminEmail,
    subject: subject,
    body: body,
    htmlBody: htmlBody,
    name: 'KBTech Server Alert'
  });
}

function requireText(value, field, maxLength) {
  const text = String(value || '').trim();
  if (!text || text.length > maxLength) {
    throw new Error('Invalid ' + field + '.');
  }
  return text;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, function (character) {
    return {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[character];
  });
}

function jsonResponse(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}
