/**
 * KBTech (Kanan Biotech Private Limited) — Buy & Seller Order Notification Mailer
 * -------------------------------------------------------------------------------
 * Dedicated Google Apps Script Web App for Farmer Community order emails.
 *
 * Script Properties (Project Settings -> Script Properties):
 *   1. BUY_SELLER_MAIL_SECRET  (or APP_SCRIPT_SECRET)  — long random secret matching Backend/.env
 *   2. ADMIN_EMAIL             (optional)              — admin copy email (e.g. info@kananbiotech.com)
 *
 * Deploy as Web App:
 *   Execute as: Me
 *   Who has access: Anyone
 * Copy the Web App URL into Backend/.env as:
 *   BUY_SELLER_MAIL_URL=https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec
 */

function doPost(event) {
  try {
    var data = JSON.parse((event && event.postData && event.postData.contents) || '{}');
    var props = PropertiesService.getScriptProperties();
    var expectedSecret =
      props.getProperty('BUY_SELLER_MAIL_SECRET') ||
      props.getProperty('APP_SCRIPT_SECRET') ||
      '';

    if (!expectedSecret || !data.secret || data.secret !== expectedSecret) {
      return jsonResponse({ success: false, error: 'Unauthorized request.' });
    }

    if (data.action !== 'order_event') {
      return jsonResponse({ success: false, error: 'Unsupported action: ' + data.action });
    }

    var results = sendOrderEventEmails(data, props);
    return jsonResponse({ success: true, sent: results });
  } catch (error) {
    console.error('BuySellerOrders Error:', error);
    return jsonResponse({ success: false, error: String(error.message || error) });
  }
}

function sendOrderEventEmails(data, props) {
  var order = data.order || {};
  var eventType = String(data.event_type || 'tracking_updated');
  var actorRole = String(data.actor_role || 'system');
  var actorName = String(data.actor_name || '');
  var updateNote = String(data.note || '').trim();
  var buyerEmail = String(data.buyer_email || '').trim();
  var sellerEmail = String(data.seller_email || '').trim();
  var adminEmail = String(data.admin_email || props.getProperty('ADMIN_EMAIL') || '').trim();
  var isPickup = order.delivery_type === 'Farm Pickup';

  var meta = getEventMeta(eventType, isPickup, actorRole);
  var orderCode = String(order.order_code || 'ORDER');
  var sent = { buyer: false, seller: false, admin: false };

  // 1. Send Buyer Email
  if (isValidEmail(buyerEmail)) {
    var buyerSubject = '[' + orderCode + '] ' + meta.buyerSubject + ' — ' + order.fish_name;
    var buyerBody = buildOrderEmailText(order, meta.buyerTitle, meta.buyerMessage, updateNote, 'buyer', actorName);
    var buyerHtml = buildOrderEmailHtml(order, meta, meta.buyerTitle, meta.buyerMessage, updateNote, 'buyer', actorName);
    MailApp.sendEmail({
      to: buyerEmail,
      subject: buyerSubject,
      body: buyerBody,
      htmlBody: buyerHtml,
      name: 'KBTech Farmer Community',
      replyTo: isValidEmail(sellerEmail) ? sellerEmail : undefined
    });
    sent.buyer = true;
  }

  // 2. Send Seller Email
  if (isValidEmail(sellerEmail)) {
    var sellerSubject = '[' + orderCode + '] ' + meta.sellerSubject + ' — ' + order.fish_name;
    var sellerBody = buildOrderEmailText(order, meta.sellerTitle, meta.sellerMessage, updateNote, 'seller', actorName);
    var sellerHtml = buildOrderEmailHtml(order, meta, meta.sellerTitle, meta.sellerMessage, updateNote, 'seller', actorName);
    MailApp.sendEmail({
      to: sellerEmail,
      subject: sellerSubject,
      body: sellerBody,
      htmlBody: sellerHtml,
      name: 'KBTech Farmer Community',
      replyTo: isValidEmail(buyerEmail) ? buyerEmail : undefined
    });
    sent.seller = true;
  }

  // 3. Optional Admin Oversight Copy (for new orders & cancellations)
  if (
    isValidEmail(adminEmail) &&
    adminEmail !== buyerEmail &&
    adminEmail !== sellerEmail &&
    (eventType === 'order_placed' || eventType === 'order_cancelled' || eventType === 'order_delivered')
  ) {
    var adminSubject = '[KBTech Market · ' + meta.badge + '] ' + orderCode + ' — ' + order.fish_name;
    var adminBody = buildOrderEmailText(order, meta.badge + ': ' + orderCode, 'Marketplace activity recorded.', updateNote, 'admin', actorName);
    var adminHtml = buildOrderEmailHtml(order, meta, meta.badge + ': ' + orderCode, 'Marketplace order activity notification for admin.', updateNote, 'admin', actorName);
    MailApp.sendEmail({
      to: adminEmail,
      subject: adminSubject,
      body: adminBody,
      htmlBody: adminHtml,
      name: 'KBTech Order Monitor'
    });
    sent.admin = true;
  }

  return sent;
}

function getEventMeta(eventType, isPickup, actorRole) {
  switch (eventType) {
    case 'order_placed':
      return {
        badge: 'NEW ORDER',
        color: '#0b7a53',
        buyerSubject: 'Order Placed Successfully',
        buyerTitle: 'Thank you! Your order request is placed.',
        buyerMessage: 'We have shared your order with the farm. You will receive another email as soon as the farmer confirms it.',
        sellerSubject: 'New Buyer Order Received!',
        sellerTitle: 'You received a new fish order!',
        sellerMessage: 'Please open your KBTech Dashboard → Sales & Tracking to confirm this order and share pickup/delivery timing.'
      };
    case 'order_confirmed':
      return {
        badge: 'CONFIRMED',
        color: '#0b7a53',
        buyerSubject: 'Order Confirmed by Farm',
        buyerTitle: 'Great news! Your order is confirmed.',
        buyerMessage: 'The farmer has confirmed your order and will prepare your fresh catch shortly.',
        sellerSubject: 'Order Confirmed',
        sellerTitle: 'You confirmed this order.',
        sellerMessage: 'The buyer has been notified. Mark it Harvested & Packed once ready.'
      };
    case 'order_packed':
      return {
        badge: 'HARVESTED & PACKED',
        color: '#0f766e',
        buyerSubject: 'Harvested & Packed',
        buyerTitle: 'Your fish is harvested & packed fresh!',
        buyerMessage: 'Your order is packed and getting ready for ' + (isPickup ? 'farm pickup.' : 'dispatch.'),
        sellerSubject: 'Marked Harvested & Packed',
        sellerTitle: 'Order marked as Harvested & Packed.',
        sellerMessage: 'The buyer has been notified. Update tracking when ready for ' + (isPickup ? 'pickup.' : 'delivery.')
      };
    case 'order_out_for_delivery':
      return {
        badge: isPickup ? 'READY FOR PICKUP' : 'OUT FOR DELIVERY',
        color: '#07110e',
        buyerSubject: isPickup ? 'Ready for Farm Pickup' : 'Out for Delivery',
        buyerTitle: isPickup ? 'Your order is ready for farm pickup!' : 'Your order is on the way!',
        buyerMessage: isPickup
          ? 'Please visit the farm during your selected slot and bring your Order ID.'
          : 'Your fresh fish order has been dispatched. See driver/ETA details below.',
        sellerSubject: isPickup ? 'Marked Ready for Pickup' : 'Dispatched / Out for Delivery',
        sellerTitle: isPickup ? 'Buyer notified for farm pickup.' : 'Order marked Out for Delivery.',
        sellerMessage: 'Once handed over, mark the order as ' + (isPickup ? 'Picked Up.' : 'Delivered.')
      };
    case 'order_delivered':
      return {
        badge: isPickup ? 'PICKED UP' : 'DELIVERED',
        color: '#0b7a53',
        buyerSubject: isPickup ? 'Order Picked Up — Thank You' : 'Order Delivered — Thank You',
        buyerTitle: isPickup ? 'Order picked up!' : 'Order delivered!',
        buyerMessage: 'Thank you for buying directly from a local farmer on KBTech Farmer Community.',
        sellerSubject: 'Order Completed',
        sellerTitle: 'Order completed successfully!',
        sellerMessage: 'Your listing stock and revenue summary in Dashboard → Sales & Tracking have been updated.'
      };
    case 'order_cancelled':
      return {
        badge: 'CANCELLED',
        color: '#dc2626',
        buyerSubject: 'Order Cancelled',
        buyerTitle: 'Your order has been cancelled.',
        buyerMessage: actorRole === 'buyer'
          ? 'You cancelled this order. The farmer has been notified.'
          : 'The farmer cancelled this order. Please contact them if you have questions or browse other nearby farms.',
        sellerSubject: 'Order Cancelled',
        sellerTitle: 'This order has been cancelled.',
        sellerMessage: actorRole === 'seller'
          ? 'You cancelled this order. The buyer has been notified.'
          : 'The buyer cancelled this order.'
      };
    default:
      return {
        badge: 'TRACKING UPDATE',
        color: '#0b7a53',
        buyerSubject: 'Live Tracking Updated',
        buyerTitle: 'New tracking update on your order.',
        buyerMessage: 'The farmer posted an update with the latest status, driver, or timing details.',
        sellerSubject: 'Tracking Updated',
        sellerTitle: 'Order tracking details saved.',
        sellerMessage: 'The buyer has received this latest tracking update.'
      };
  }
}

function buildOrderEmailText(order, title, message, updateNote, audience, actorName) {
  var lines = [
    'KBTech Farmer Community — Kanan Biotech Private Limited',
    '====================================================',
    title,
    '',
    message,
    ''
  ];
  if (updateNote) {
    lines.push('Update Note: ' + updateNote + (actorName ? ' (' + actorName + ')' : ''));
    lines.push('');
  }
  lines.push('Order ID: ' + (order.order_code || ''));
  lines.push('Item: ' + order.fish_name);
  lines.push('Quantity: ' + order.quantity + ' ' + order.unit + ' x Rs.' + order.unit_price);
  lines.push('Total: Rs.' + order.total_price);
  lines.push('Payment: ' + (order.payment_method || ''));
  lines.push('Fulfillment: ' + (order.delivery_type || '') + ' (' + (order.delivery_slot || '') + ')');
  if (order.estimated_delivery) lines.push('ETA: ' + order.estimated_delivery);
  if (order.courier_name) lines.push('Driver / Courier: ' + order.courier_name + (order.courier_phone ? ' (' + order.courier_phone + ')' : ''));
  if (order.vehicle_number) lines.push('Vehicle No: ' + order.vehicle_number);
  lines.push('');
  if (audience !== 'seller') {
    lines.push('Farm Details: ' + (order.farm_name || '') + ' | Phone: ' + (order.farm_phone || ''));
    if (order.farm_location) lines.push('Farm Location: ' + order.farm_location);
  }
  if (audience !== 'buyer') {
    lines.push('Buyer Details: ' + (order.buyer_name || '') + ' | Phone: ' + (order.buyer_phone || ''));
    if (order.buyer_alt_phone) lines.push('Alt Phone: ' + order.buyer_alt_phone);
    if (order.delivery_address) {
      lines.push('Delivery Address: ' + order.delivery_address + (order.landmark ? ', Near ' + order.landmark : '') + (order.pincode ? ' - ' + order.pincode : ''));
    }
  }
  lines.push('');
  lines.push('— KBTech (Kanan Biotech Private Limited)');
  return lines.join('\n');
}

function buildOrderEmailHtml(order, meta, title, message, updateNote, audience, actorName) {
  var rows = [];
  rows.push(detailRow('Order ID', '<b>' + escapeHtml(order.order_code) + '</b>'));
  rows.push(detailRow('Fish / Item', escapeHtml(order.fish_name)));
  rows.push(detailRow('Quantity', escapeHtml(order.quantity + ' ' + order.unit + ' × ₹' + order.unit_price)));
  rows.push(detailRow('Total Amount', '<b style="color:#0b7a53;font-size:15px;">₹' + escapeHtml(order.total_price) + '</b>'));
  rows.push(detailRow('Payment', escapeHtml(order.payment_method || '—')));
  rows.push(detailRow('Delivery', escapeHtml((order.delivery_type || '') + ' · ' + (order.delivery_slot || ''))));
  if (order.estimated_delivery) rows.push(detailRow('Estimated Time', escapeHtml(order.estimated_delivery)));
  if (order.courier_name || order.courier_phone) {
    rows.push(detailRow('Driver / Courier', escapeHtml((order.courier_name || '') + (order.courier_phone ? ' (' + order.courier_phone + ')' : ''))));
  }
  if (order.vehicle_number) rows.push(detailRow('Vehicle No.', escapeHtml(order.vehicle_number)));

  var contactBlock = '';
  if (audience !== 'seller') {
    contactBlock +=
      '<div style="background:#f3f1ea;border-radius:10px;padding:12px 14px;margin-top:14px;font-size:13px;">' +
      '<div style="font-weight:bold;color:#0b7a53;margin-bottom:4px;">Farm / Seller Contact</div>' +
      '<div><b>' + escapeHtml(order.farm_name || 'KBTech Farm') + '</b></div>' +
      '<div>Phone: <a href="tel:' + escapeHtml(order.farm_phone || '') + '" style="color:#07110e;font-weight:bold;">' + escapeHtml(order.farm_phone || '—') + '</a></div>' +
      (order.farm_location ? '<div style="color:#4b5563;">' + escapeHtml(order.farm_location) + '</div>' : '') +
      '</div>';
  }
  if (audience !== 'buyer') {
    var addr = (order.delivery_address || '') +
      (order.landmark ? ', Near ' + order.landmark : '') +
      (order.pincode ? ' - ' + order.pincode : '');
    contactBlock +=
      '<div style="background:#dcefe4;border-radius:10px;padding:12px 14px;margin-top:12px;font-size:13px;">' +
      '<div style="font-weight:bold;color:#0b7a53;margin-bottom:4px;">Buyer Contact</div>' +
      '<div><b>' + escapeHtml(order.buyer_name || 'Buyer') + '</b></div>' +
      '<div>Phone: <a href="tel:' + escapeHtml(order.buyer_phone || '') + '" style="color:#07110e;font-weight:bold;">' + escapeHtml(order.buyer_phone || '—') + '</a>' +
      (order.buyer_alt_phone ? ' · Alt: ' + escapeHtml(order.buyer_alt_phone) : '') + '</div>' +
      (addr ? '<div style="color:#374151;">Address: ' + escapeHtml(addr) + '</div>' : '') +
      '</div>';
  }

  var noteBlock = updateNote
    ? '<div style="margin:14px 0;padding:12px 14px;border-left:4px solid ' + meta.color + ';background:#f9fafb;font-size:13px;">' +
      '<b>Update Note' + (actorName ? ' (' + escapeHtml(actorName) + ')' : '') + ':</b><br>' +
      escapeHtml(updateNote) + '</div>'
    : '';

  return (
    '<div style="font-family:Arial,sans-serif;max-width:620px;margin:0 auto;border:1px solid #e5e7eb;border-radius:14px;overflow:hidden;background:#ffffff;">' +
    '<div style="background:#07110e;padding:20px 24px;color:#f3f1ea;">' +
    '<div style="display:inline-block;background:' + meta.color + ';color:#ffffff;font-size:11px;font-weight:bold;letter-spacing:0.08em;padding:4px 10px;border-radius:999px;">' + escapeHtml(meta.badge) + '</div>' +
    '<h2 style="margin:12px 0 4px;font-size:20px;color:#ffffff;">' + escapeHtml(title) + '</h2>' +
    '<p style="margin:0;font-size:13px;color:#b9f7d9;">KBTech Farmer Community · Kanan Biotech Private Limited</p>' +
    '</div>' +
    '<div style="padding:20px 24px;color:#111827;line-height:1.5;">' +
    '<p style="margin-top:0;font-size:14px;">' + escapeHtml(message) + '</p>' +
    noteBlock +
    '<table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:10px;">' +
    rows.join('') +
    '</table>' +
    contactBlock +
    '<p style="margin:20px 0 0;font-size:11px;color:#6b7280;text-align:center;">' +
    'Direct Farm-to-Buyer Marketplace · KBTech (Kanan Biotech Private Limited)' +
    '</p>' +
    '</div></div>'
  );
}

function detailRow(label, valueHtml) {
  return (
    '<tr>' +
    '<td style="padding:8px 10px;border-bottom:1px solid #e5e7eb;color:#6b7280;width:38%;">' + escapeHtml(label) + '</td>' +
    '<td style="padding:8px 10px;border-bottom:1px solid #e5e7eb;color:#111827;">' + valueHtml + '</td>' +
    '</tr>'
  );
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email || '').trim());
}

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
    return {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[ch];
  });
}

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
