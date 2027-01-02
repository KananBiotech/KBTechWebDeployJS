/**
 * KBTech (Kanan Biotech Private Limited) — Sell Fish Photo Drive Uploader
 * ----------------------------------------------------------------------
 * Standalone Google Apps Script Web App for Farmer Community "Sell Your Fish"
 * verified camera photos.
 *
 * Organizes photos automatically as:
 *   <Parent Drive Folder> / Sell Fish / <Fish Name> / <photo>.jpg
 *   e.g. Sell Fish/Rohu/, Sell Fish/Catla/, Sell Fish/Tiger Prawn/
 *
 * Script Properties (Project Settings -> Script Properties):
 *   1. SELL_FISH_DRIVE_SECRET      — (or DRIVE_UPLOAD_SECRET) matching Backend/.env
 *   2. SELL_FISH_DRIVE_FOLDER_ID   — target Google Drive parent folder ID
 *
 * Deploy as Web App:
 *   Execute as: Me
 *   Who has access: Anyone
 * Paste the /exec URL into Backend/.env as:
 *   SELL_FISH_DRIVE_SCRIPT_URL=https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec
 *   SELL_FISH_DRIVE_SECRET=<same secret>
 *   SELL_FISH_DRIVE_FOLDER_ID=<your folder id>
 */

var MAX_BASE64_LENGTH = 2000000;

function doPost(event) {
  try {
    var raw = (event && event.postData && event.postData.contents) || '{}';
    var data = JSON.parse(raw);

    var props = PropertiesService.getScriptProperties();
    var expectedSecret =
      props.getProperty('SELL_FISH_DRIVE_SECRET') ||
      props.getProperty('DRIVE_UPLOAD_SECRET') ||
      '';

    if (!expectedSecret || !data.secret || data.secret !== expectedSecret) {
      return jsonResponse({ success: false, error: 'Unauthorized request.' });
    }

    if (data.action !== 'upload_sell_fish_image') {
      return jsonResponse({ success: false, error: 'Unsupported action: ' + data.action });
    }

    var parentFolderId = String(
      data.parent_folder_id ||
      props.getProperty('SELL_FISH_DRIVE_FOLDER_ID') ||
      ''
    ).trim();

    if (!parentFolderId) {
      return jsonResponse({ success: false, error: 'SELL_FISH_DRIVE_FOLDER_ID is missing.' });
    }

    var base64Data = String(data.image_base64 || '').trim();
    if (!base64Data) {
      return jsonResponse({ success: false, error: 'image_base64 is required.' });
    }
    if (base64Data.length > MAX_BASE64_LENGTH) {
      return jsonResponse({ success: false, error: 'Image exceeds allowed upload size.' });
    }

    var mimeType = sanitizeMimeType(data.mime_type);
    var ext = extensionForMime(mimeType);
    var rootFolderName = sanitizeFolderName(data.root_folder_name || 'Sell Fish');
    var flatFolder = Boolean(data.flat_folder === true);
    var fishFolderName = sanitizeFolderName(data.folder_name || data.fish_name || 'Unidentified Fish');
    var sellerName = sanitizeFilePart(data.seller_name || 'Farmer');
    var reasonText = String(data.reason || '').trim().slice(0, 260);
    var timestamp = new Date();

    var parentFolder = DriveApp.getFolderById(parentFolderId);
    var targetFolder;
    var folderPath;
    if (flatFolder) {
      // Non-fish / rejected captures stored directly inside <Parent>/NotFish/
      targetFolder = findOrCreateSubfolder(parentFolder, rootFolderName);
      folderPath = targetFolder.getName();
    } else {
      // Verified real fish stored inside <Parent>/Sell Fish/<Fish Name>/
      var sellFishRoot = findOrCreateSubfolder(parentFolder, rootFolderName);
      targetFolder = findOrCreateSubfolder(sellFishRoot, fishFolderName);
      folderPath = rootFolderName + '/' + targetFolder.getName();
    }

    var stamp = Utilities.formatDate(timestamp, 'UTC', 'yyyyMMdd_HHmmss');
    var fileName =
      sanitizeFilePart(data.file_name || '') ||
      stamp + '_' + sanitizeFilePart(flatFolder ? rootFolderName : fishFolderName) + '_' + sellerName + '.' + ext;

    var bytes = Utilities.base64Decode(base64Data);
    var blob = Utilities.newBlob(bytes, mimeType, fileName);
    var file = targetFolder.createFile(blob);

    file.setDescription(
      (flatFolder ? 'Status: Rejected (Not a Real Fish Photo)' : 'Fish: ' + fishFolderName) +
      '\nFolder Path: ' + folderPath +
      (reasonText ? '\nGemini Reason: ' + reasonText : '') +
      '\nSeller: ' + String(data.seller_name || 'Farmer').slice(0, 80) +
      '\nUploaded (UTC): ' + timestamp.toISOString() +
      '\nSource: KBTech Farmer Community — Sell Your Fish (Gemini Check)'
    );

    return jsonResponse({
      success: true,
      file_id: file.getId(),
      file_name: file.getName(),
      file_url: 'https://drive.google.com/file/d/' + file.getId() + '/view',
      folder_id: targetFolder.getId(),
      folder_name: targetFolder.getName(),
      folder_path: folderPath,
      folder_url: 'https://drive.google.com/drive/folders/' + targetFolder.getId(),
      parent_folder_id: parentFolderId
    });
  } catch (error) {
    console.error('SellFishDriveUpload Error:', error);
    return jsonResponse({ success: false, error: String(error && error.message ? error.message : error) });
  }
}

function findOrCreateSubfolder(parentFolder, targetName) {
  var targetLower = targetName.toLowerCase();
  var folders = parentFolder.getFolders();
  while (folders.hasNext()) {
    var existing = folders.next();
    if (String(existing.getName() || '').trim().toLowerCase() === targetLower) {
      return existing;
    }
  }
  return parentFolder.createFolder(targetName);
}

function sanitizeFolderName(name) {
  var clean = String(name || '')
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 96);
  return clean || 'Unidentified Fish';
}

function sanitizeFilePart(value) {
  return String(value || '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
}

function sanitizeMimeType(mime) {
  var lower = String(mime || '').toLowerCase().trim();
  if (lower === 'image/png' || lower === 'image/webp' || lower === 'image/jpeg' || lower === 'image/jpg') {
    return lower === 'image/jpg' ? 'image/jpeg' : lower;
  }
  return 'image/jpeg';
}

function extensionForMime(mime) {
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  return 'jpg';
}

function jsonResponse(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}
