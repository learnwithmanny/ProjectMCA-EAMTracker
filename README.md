# EAM on Azure – Quick Start

## 1) Prerequisites
- Node.js 18+
- An Azure subscription
- Azure SQL Database server + database
- Microsoft Entra ID (formerly Azure AD) app registration

## 2) Azure SQL – create schema
- Connect with Azure Data Studio or sqlcmd and run:
```
:r ./sql/schema.sql
```
(or copy the file contents and execute).

## 3) Entra ID App Registration
1. Go to Entra ID → App registrations → New registration.
2. Name: `EAM App`
3. Supported account types: Single tenant (recommended for projects).
4. Redirect URI (web): `https://your-app-service.azurewebsites.net/auth/callback`
5. After creation, note **Application (client) ID** and **Directory (tenant) ID**.
6. Certificates & secrets → New client secret → note the value.
7. Authentication → Enable `ID tokens (OIDC)` only.
8. Add your local redirect `http://localhost:3000/auth/callback` if running locally.

## 4) Environment variables (.env)
Copy `.env.example` to `.env` and fill values:
```
TENANT_ID=...
CLIENT_ID=...
CLIENT_SECRET=...
APP_URL=https://your-app-service.azurewebsites.net
REDIRECT_PATH=/auth/callback
SESSION_SECRET=very_long_random_string
SQL_SERVER=tcp:your-sql-server.database.windows.net
SQL_DATABASE=EAMDB
SQL_USER=sqladmin
SQL_PASSWORD=StrongP@ssw0rd!
SQL_ENCRYPT=true
```

## 5) Run locally
```
npm install
npm run start
# open http://localhost:3000
```

## 6) Deploy to Azure App Service
1. Create a **Linux** App Service (Node 18 LTS stack).
2. In App Service → Configuration → Application settings, add the same keys from `.env`.
3. Deployment options:
   - **Zip Deploy**: zip the folder and upload via `az webapp deploy`:
     ```bash
     zip -r app.zip .
     az webapp deploy --resource-group <rg> --name <app-name> --src-path app.zip
     ```
   - **GitHub Actions**: Connect your repo → choose Node.js build.
4. Ensure `Redirect URI` in the app registration matches `https://<app-name>.azurewebsites.net/auth/callback`.
5. Browse to `https://<app-name>.azurewebsites.net` and sign in.

## 7) Make yourself Admin
After your first sign-in, fetch your `Oid` from the Users table and run:
```sql
UPDATE Users SET Role='Admin' WHERE Oid='<your-oid>';
```

## 8) Notes
- This sample uses session cookies after OIDC login. APIs check session & role.
- For production hardenings: use a distributed session store (e.g., Redis), add CSRF on form endpoints, and set `cookie.secure=true`.
- To call Microsoft Graph or other APIs, request additional scopes and validate tokens accordingly.
