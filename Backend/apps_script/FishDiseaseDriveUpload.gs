/**
 * KBTech (Kanan Biotech Private Limited) — Fish Disease Photo Drive Uploader
 * --------------------------------------------------------------------------
 * Dedicated Google Apps Script Web App that stores fish disease photos in
 * Google Drive, automatically organized as: ONE DISEASE = ONE FOLDER inside
 * your target parent folder.
 *
 * Target Parent Folder:
 *   https://drive.google.com/drive/folders/13aK8HI71hTXNtZCfhSb3E5k5bXDgFFRt?usp=sharing
 *
 * Setup (Project Settings -> Script Properties):
 *   1. DRIVE_UPLOAD_SECRET           — long random secret matching Backend / AI-VoiceAssistantDoctor .env
 *   2. FISH_DISEASE_DRIVE_FOLDER_ID  — (optional) overrides default 13aK8HI71hTXNtZCfhSb3E5k5bXDgFFRt
 *
 * Deploy as Web App:
 *   Execute as: Me
 *   Who has access: Anyone
 * Copy the /exec Web App URL into AI-VoiceAssistantDoctor/.env as:
 *   DRIVE_UPLOAD_SCRIPT_URL=https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec
 *   DRIVE_UPLOAD_SECRET=<same secret>
 */

var DEFAULT_PARENT_FOLDER_ID = '13aK8HI71hTXNtZCfhSb3E5k5bXDgFFRt';
var MAX_BASE64_LENGTH = 2000000; // ~1.5 MB binary image

function doPost(event) {
  try {
    var raw = (event && event.postData && event.postData.contents) || '{}';
    var data = JSON.parse(raw);

    var props = PropertiesService.getScriptProperties();
    var expectedSecret =
      props.getProperty('DRIVE_UPLOAD_SECRET') ||
      props.getProperty('APP_SCRIPT_SECRET') ||
      '';

    if (!expectedSecret || !data.secret || data.secret !== expectedSecret) {
      return jsonResponse({ success: false, error: 'Unauthorized request.' });
    }

    if (data.action === 'upload_fish_disease_image') {
      var result = saveFishDiseaseImage(data, props);
      return jsonResponse(result);
    }

    if (data.action === 'upload_sell_fish_image') {
      var sellResult = saveSellFishImage(data, props);
      return jsonResponse(sellResult);
    }

    return jsonResponse({ success: false, error: 'Unsupported action: ' + data.action });
  } catch (error) {
    console.error('FishDiseaseDriveUpload Error:', error);
    return jsonResponse({ success: false, error: String(error && error.message ? error.message : error) });
  }
}

function saveFishDiseaseImage(data, props) {
  var parentFolderId = String(
    data.parent_folder_id ||
    props.getProperty('FISH_DISEASE_DRIVE_FOLDER_ID') ||
    DEFAULT_PARENT_FOLDER_ID
  ).trim();

  if (!parentFolderId) {
    throw new Error('Parent Google Drive folder ID is missing.');
  }

  var base64Data = String(data.image_base64 || '').trim();
  if (!base64Data) {
    throw new Error('image_base64 is required.');
  }
  if (base64Data.length > MAX_BASE64_LENGTH) {
    throw new Error('Image exceeds allowed upload size.');
  }

  var mimeType = sanitizeMimeType(data.mime_type);
  var ext = extensionForMime(mimeType);
  var fishNameLabel = String(data.fish_name || '').trim();
  var rawDiseaseLabel = String(data.raw_disease_name || '').trim();
  var folderName = sanitizeFolderName(
    data.folder_name ||
    (fishNameLabel && rawDiseaseLabel ? fishNameLabel + ' - ' + rawDiseaseLabel : '') ||
    data.disease_name ||
    'Unknown Fish - Unidentified Fish Disease'
  );
  var farmerName = sanitizeFilePart(data.farmer_name || 'Farmer');
  var questionText = String(data.question || '').trim().slice(0, 400);
  var language = String(data.language || 'en').slice(0, 10);
  var timestamp = new Date();

  var parentFolder = DriveApp.getFolderById(parentFolderId);
  var diseaseFolder = findOrCreateSubfolder(parentFolder, folderName);

  var stamp = Utilities.formatDate(timestamp, 'UTC', 'yyyyMMdd_HHmmss');
  var fileName =
    sanitizeFilePart(data.file_name || '') ||
    stamp + '_' + sanitizeFilePart(folderName) + '_' + farmerName + '.' + ext;

  var bytes = Utilities.base64Decode(base64Data);
  var blob = Utilities.newBlob(bytes, mimeType, fileName);
  var file = diseaseFolder.createFile(blob);

  file.setDescription(
    'Fish: ' + (fishNameLabel || 'Unknown Fish') +
    '\nDisease: ' + (rawDiseaseLabel || folderName) +
    '\nFolder: ' + folderName +
    '\nFarmer: ' + String(data.farmer_name || 'Farmer').slice(0, 80) +
    '\nLanguage: ' + language +
    '\nQuestion: ' + (questionText || 'Photo diagnosis') +
    '\nUploaded (UTC): ' + timestamp.toISOString() +
    '\nSource: KBTech Fish Doctor Desk'
  );

  return {
    success: true,
    file_id: file.getId(),
    file_name: file.getName(),
    file_url: 'https://drive.google.com/file/d/' + file.getId() + '/view',
    folder_id: diseaseFolder.getId(),
    folder_name: diseaseFolder.getName(),
    folder_url: 'https://drive.google.com/drive/folders/' + diseaseFolder.getId(),
    parent_folder_id: parentFolderId
  };
}

function saveSellFishImage(data, props) {
  var parentFolderId = String(
    data.parent_folder_id ||
    props.getProperty('SELL_FISH_DRIVE_FOLDER_ID') ||
    props.getProperty('FISH_DISEASE_DRIVE_FOLDER_ID') ||
    DEFAULT_PARENT_FOLDER_ID
  ).trim();

  if (!parentFolderId) {
    throw new Error('Parent Google Drive folder ID is missing.');
  }

  var base64Data = String(data.image_base64 || '').trim();
  if (!base64Data) {
    throw new Error('image_base64 is required.');
  }
  if (base64Data.length > MAX_BASE64_LENGTH) {
    throw new Error('Image exceeds allowed upload size.');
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

  return {
    success: true,
    file_id: file.getId(),
    file_name: file.getName(),
    file_url: 'https://drive.google.com/file/d/' + file.getId() + '/view',
    folder_id: targetFolder.getId(),
    folder_name: targetFolder.getName(),
    folder_path: folderPath,
    folder_url: 'https://drive.google.com/drive/folders/' + targetFolder.getId(),
    parent_folder_id: parentFolderId
  };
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
  return clean || 'Unknown Fish - Unidentified Fish Disease';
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
