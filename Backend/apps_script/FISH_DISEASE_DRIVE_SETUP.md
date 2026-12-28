# Fish Disease Google Drive Upload Setup

Fish Doctor Desk automatically analyzes uploaded aquafarming/fish photos with Gemini. Whenever a photo is fish-related **and** shows or asks about a fish disease, the server uploads the compressed image into your Google Drive folder organized as **one folder per disease**:

Target Drive folder:
`https://drive.google.com/drive/folders/13aK8HI71hTXNtZCfhSb3E5k5bXDgFFRt?usp=sharing`

Folder ID:
`13aK8HI71hTXNtZCfhSb3E5k5bXDgFFRt`

## 1. Deploy the Google Apps Script Web App

Why Apps Script? It matches KBTech's existing email relays (`Code.gs` and `BuySellerOrders.gs`), requires no service-account JSON or OAuth token refresh, and works cleanly on Vercel serverless.

1. Open [script.google.com](https://script.google.com) using the Google account that owns/can edit the target folder above.
2. Create a **New project** (e.g., `KBTech Fish Disease Drive Uploader`).
3. Replace `Code.gs` with [`apps_script/FishDiseaseDriveUpload.gs`](./FishDiseaseDriveUpload.gs).
4. Open **Project Settings → Script Properties** and add:
   - `DRIVE_UPLOAD_SECRET` = a long random secret string
   - `FISH_DISEASE_DRIVE_FOLDER_ID` = `13aK8HI71hTXNtZCfhSb3E5k5bXDgFFRt`
5. Click **Deploy → New deployment → Web app**:
   - **Execute as:** Me
   - **Who has access:** Anyone
6. Authorize Google Drive access when prompted and copy the deployed `/exec` URL.

## 2. Set Environment Variables

Add these to `AI-VoiceAssistantDoctor/.env` (and your Vercel project settings for `AI-VoiceAssistantDoctor`):

```env
DRIVE_UPLOAD_SCRIPT_URL=https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec
DRIVE_UPLOAD_SECRET=your-same-long-random-secret
FISH_DISEASE_DRIVE_FOLDER_ID=13aK8HI71hTXNtZCfhSb3E5k5bXDgFFRt
```

Restart `AI-VoiceAssistantDoctor`. Never expose these values in `Frontend/.env` (`VITE_*`).

## 3. Folder Organization Example

Inside `13aK8HI71hTXNtZCfhSb3E5k5bXDgFFRt`, the script automatically reuses (or creates once) one folder per **`{Fish Name} - {Disease Name}`** combination:

- `Rohu - Black Spot Disease/` (all Rohu + Black Spot photos go here)
- `Catla - Black Spot Disease/` (same disease, different fish → separate folder)
- `Rohu - Fin Rot and Tail Rot/` (same fish, different disease → separate folder)
- `Tilapia - White Spot (Ich)/`
- `Pangasius - Red Spot Disease/`
- `Unknown Fish - Unidentified Fish Disease/`
