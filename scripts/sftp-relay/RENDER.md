# Deploy SFTP preview on Render

This is a **second** Render Web Service (separate from `dealer-dave-sales-hub`).
It only serves `POST /preview` for **Test connection & fetch**.

## 1. Create the preview service

1. [Render Dashboard](https://dashboard.render.com) → **New** → **Web Service**
2. Connect the same GitHub repo: `dealer-dave-sales-hub`
3. Settings:

| Field | Value |
| --- | --- |
| Name | `dealeriq-sftp-preview` (or similar) |
| Root Directory | `scripts/sftp-relay` |
| Runtime | Node |
| Build Command | `npm install` |
| Start Command | `npm run preview` |
| Instance | Free or Starter |

4. Environment variables on **this** preview service:

| Key | Value |
| --- | --- |
| `SFTP_PREVIEW_SECRET` | Long random string (same value you will put on the main app) |
| `SFTP_PREVIEW_POLICY` | `./preview-policy.render.json` |
| `PORT` | Set automatically by Render |

Generate a secret (PowerShell):

```powershell
-join ((48..57 + 97..122) | Get-Random -Count 48 | ForEach-Object { [char]$_ })
```

5. Deploy. When live, open:

`https://dealeriq-sftp-preview.onrender.com/preview`

A browser GET will 404; that is normal. Only signed `POST` works.

## 2. Wire the main DealerIQ app

On **dealer-dave-sales-hub** → Environment, add:

| Key | Value |
| --- | --- |
| `SFTP_PREVIEW_URL` | `https://dealeriq-sftp-preview.onrender.com/preview` |
| `SFTP_PREVIEW_SECRET` | **Exact same** secret as the preview service |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API → `service_role` |

Save → wait for redeploy.

## 3. Local `.env` (optional, for `npm run dev`)

Use the **same three** values as on the main Render app.

## 4. Policy note (Claycooley Sherman)

`preview-policy.render.json` is pre-filled for:

- Feed id: `fc8dec3f-9d03-4196-a0f1-33054ddd39e2`
- Dealership: `4c8a6404-3f68-4a3e-a0c7-34c61903c781`
- Host / folder / pattern matching the saved SFTP draft

If you change host, folder, pattern, or keyword in the app, update this policy and redeploy the preview service.

## 5. Test

1. In DealerIQ → Integrations → SFTP → save connection + password  
2. **Test connection & fetch**  
3. Expect a real filename (e.g. newest `*.csv`), not a missing-secret error  

No inventory is imported by this test.
