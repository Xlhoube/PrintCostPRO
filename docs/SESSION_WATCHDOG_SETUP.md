# Session Watchdog Setup (Appwrite + Google Apps Script → Gmail)

Monitors active Appwrite Cloud sessions per account and emails an alert to **`printcostpro.support@gmail.com`** whenever an account exceeds the allowed concurrent sessions threshold (default: **`3`**). No third-party email services or SMTP passwords required.

---

## Step 1 — Create the Google Apps Script Webhook (2 min)

1. Open [script.google.com](https://script.google.com) signed into **`printcostpro.support@gmail.com`** and click **New project**.
2. Paste this code into `Code.gs`:

```javascript
function doPost(e) {
  try {
    var payload = JSON.parse(e.postData.contents || '{}');
    var expectedSecret = PropertiesService.getScriptProperties().getProperty('WATCHDOG_SECRET');

    if (expectedSecret && payload.secret !== expectedSecret) {
      return ContentService.createTextOutput(JSON.stringify({ ok: false, error: 'unauthorized' }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    var to = payload.to || 'printcostpro.support@gmail.com';
    var subject = payload.subject || '[PrintCost Pro] Alerta de sessoes';
    var body = payload.body || '';

    GmailApp.sendEmail(to, subject, body);

    return ContentService.createTextOutput(JSON.stringify({ ok: true }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
```

3. Open **Project Settings (gear icon) → Script Properties → Add script property**:
   - **Property:** `WATCHDOG_SECRET`
   - **Value:** any random secret string (you will paste the exact same value in Appwrite).
4. Click **Deploy → New deployment → Select type: Web app**:
   - **Execute as:** `Me`
   - **Who has access:** `Anyone`
5. Authorize Gmail sending when prompted, then copy the generated **`/exec` URL**.

---

## Step 2 — Deploy `session-watchdog` in Appwrite

In Appwrite Cloud → **Functions → `+ Create function` → Connect Git repository (`Xlhoube/PrintCostPRO`)**:

- **Function name:** `session-watchdog`
- **Runtime:** `Node.js 22`
- **Public:** **OFF** *(internal trigger only)*
- **Branch:** `main`
- **Root directory:** `./functions/session-watchdog`
- **Entrypoint:** `src/main.mjs`
- **Build commands:** *(leave empty)*

In **Settings → Events**, add:
- `users.*.sessions.*.create`

*(Optional: in **Settings → Schedule**, add `0 9 * * *` for a daily morning sweep.)*

In **Settings → Environment variables**, add:

| Key | Value | Secret? |
| --- | --- | --- |
| `APPWRITE_ENDPOINT` | `https://fra.cloud.appwrite.io/v1` | No |
| `APPWRITE_PROJECT_ID` | `6b281f7e00271b313d66` | No |
| `APPWRITE_API_KEY` | API key with `users.read` and `sessions.read` | **Yes** |
| `WATCHDOG_MAX_SESSIONS` | `3` | No |
| `WATCHDOG_ALERT_EMAIL` | `printcostpro.support@gmail.com` | No |
| `GOOGLE_APPS_SCRIPT_WEBHOOK_URL` | Your `/exec` URL from Step 1 | **Yes** |
| `GOOGLE_APPS_SCRIPT_SECRET` | Same `WATCHDOG_SECRET` from Step 1 | **Yes** |
