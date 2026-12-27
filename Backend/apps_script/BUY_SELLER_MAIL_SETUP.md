# KBTech Buy & Seller Order Email Setup (Google Apps Script)

1. Go to [script.google.com](https://script.google.com) → **New project** (name it `KBTech BuySeller Orders Mailer`).
2. Paste the full code from [BuySellerOrders.gs](BuySellerOrders.gs) into `Code.gs` and save.
3. Open **Project Settings → Script Properties** and add:
   - `BUY_SELLER_MAIL_SECRET`: same long random secret you put in `Backend/.env`
   - `ADMIN_EMAIL` *(optional)*: e.g. `info@kananbiotech.com` (receives oversight copies for new orders, cancellations, and deliveries)
4. Click **Deploy → New deployment → Web app**:
   - **Execute as**: `Me`
   - **Who has access**: `Anyone`
   - Authorize Gmail / `MailApp` permission and copy the **`/exec`** Web App URL.
5. Add these two lines to **`Backend/.env`** (and your Vercel `Backend` project environment variables):
   ```env
   BUY_SELLER_MAIL_URL=https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec
   BUY_SELLER_MAIL_SECRET=your-matching-secret
   ```
6. Restart `Backend` (`npm run dev`). Every Buy/Seller order action (`order_placed`, `order_confirmed`, `order_packed`, `order_out_for_delivery`, `order_delivered`, `order_cancelled`, `tracking_updated`) will automatically email **both Buyer and Seller**!

*(If `BUY_SELLER_MAIL_URL` is left blank, `Backend` gracefully falls back to `APP_SCRIPT_URL`.)*
