const express = require('express');
const session = require('express-session');
const path = require('path');
const helmet = require('helmet');
const cfg = require('./config');
const { getPool, sql } = require('./db');
const authRoutes = require('./auth');
const { ensureAuth, requireRole } = require('./middleware/ensureAuth');
const { v4: uuidv4 } = require('uuid');
const cors = require('cors');

const app = express();

app.use(helmet());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cors());

app.set('trust proxy', 1);
app.use(session({
  secret: cfg.sessionSecret,
  resave: false,
  saveUninitialized: false,
  cookie: { secure: process.env.NODE_ENV === 'production', sameSite: 'lax' }
}));

// Static
app.use('/', express.static(path.join(__dirname, 'public')));
app.use('/app', express.static(path.join(__dirname, 'public/app')));

// Auth routes
app.use('/auth', authRoutes);

// Current user (upsert by Oid, or attach Oid to pre-created row by Email)
app.get('/api/me', ensureAuth, async (req, res) => {
  try {
    const pool = await getPool();
    const { sub: oid, email, name } = req.session.user;

    // 1) If an existing row with same Oid → update email/name
    // 2) Else if a row exists with same Email (pre-added by admin) → attach the Oid
    // 3) Else insert a new user as Employee
    await pool.request()
      .input('oid', sql.NVarChar, oid)
      .input('email', sql.NVarChar, email)
      .input('name', sql.NVarChar, name)
      .query(`
        IF EXISTS (SELECT 1 FROM Users WHERE Oid=@oid)
        BEGIN
          UPDATE Users SET Email=@email, FullName=@name, UpdatedAt=SYSUTCDATETIME() WHERE Oid=@oid;
        END
        ELSE IF EXISTS (SELECT 1 FROM Users WHERE Email=@email)
        BEGIN
          UPDATE Users SET Oid=@oid, FullName=@name, UpdatedAt=SYSUTCDATETIME() WHERE Email=@email;
        END
        ELSE
        BEGIN
          INSERT INTO Users (Oid, Email, FullName, Role) VALUES (@oid, @email, @name, 'Employee');
        END
      `);

    const r = await pool.request().input('oid', sql.NVarChar, oid).query('SELECT Role FROM Users WHERE Oid=@oid');
    const role = r.recordset[0]?.Role || 'Employee';
    req.session.roles = [role];
    res.json({ user: req.session.user, role });
  } catch (e){
    console.error(e);
    res.status(500).json({ error: 'Failed to load user' });
  }
});

/* -------------------- Assets CRUD -------------------- */
app.get('/api/assets', ensureAuth, async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query('SELECT * FROM Assets ORDER BY CreatedAt DESC');
    res.json(result.recordset);
  } catch (e){ console.error(e); res.status(500).json({ error: 'DB error' }); }
});

app.post('/api/assets', ensureAuth, requireRole('Admin'), async (req, res) => {
  try {
    const { AssetTag, Name, Category, OwnerEmail, Department, PurchaseDate, WarrantyExpiry, Status } = req.body;
    const pool = await getPool();
    const id = uuidv4();
    await pool.request()
      .input('Id', sql.NVarChar, id)
      .input('AssetTag', sql.NVarChar, AssetTag)
      .input('Name', sql.NVarChar, Name)
      .input('Category', sql.NVarChar, Category)
      .input('OwnerEmail', sql.NVarChar, OwnerEmail)
      .input('Department', sql.NVarChar, Department)
      .input('PurchaseDate', sql.Date, PurchaseDate || null)
      .input('WarrantyExpiry', sql.Date, WarrantyExpiry || null)
      .input('Status', sql.NVarChar, Status || 'In Use')
      .query(`INSERT INTO Assets(Id, AssetTag, Name, Category, OwnerEmail, Department, PurchaseDate, WarrantyExpiry, Status)
              VALUES (@Id, @AssetTag, @Name, @Category, @OwnerEmail, @Department, @PurchaseDate, @WarrantyExpiry, @Status)`);
    res.status(201).json({ id });
  } catch (e){ console.error(e); res.status(500).json({ error: 'DB error' }); }
});

app.put('/api/assets/:id', ensureAuth, requireRole('Admin'), async (req, res) => {
  try {
    const { id } = req.params;
    const { AssetTag, Name, Category, OwnerEmail, Department, PurchaseDate, WarrantyExpiry, Status } = req.body;
    const pool = await getPool();
    await pool.request()
      .input('Id', sql.NVarChar, id)
      .input('AssetTag', sql.NVarChar, AssetTag)
      .input('Name', sql.NVarChar, Name)
      .input('Category', sql.NVarChar, Category)
      .input('OwnerEmail', sql.NVarChar, OwnerEmail)
      .input('Department', sql.NVarChar, Department)
      .input('PurchaseDate', sql.Date, PurchaseDate || null)
      .input('WarrantyExpiry', sql.Date, WarrantyExpiry || null)
      .input('Status', sql.NVarChar, Status)
      .query(`UPDATE Assets SET AssetTag=@AssetTag, Name=@Name, Category=@Category, OwnerEmail=@OwnerEmail, Department=@Department,
              PurchaseDate=@PurchaseDate, WarrantyExpiry=@WarrantyExpiry, Status=@Status, UpdatedAt=SYSUTCDATETIME() WHERE Id=@Id`);
    res.json({ ok: true });
  } catch (e){ console.error(e); res.status(500).json({ error: 'DB error' }); }
});

app.delete('/api/assets/:id', ensureAuth, requireRole('Admin'), async (req, res) => {
  try {
    const { id } = req.params;
    const pool = await getPool();
    await pool.request().input('Id', sql.NVarChar, id).query('DELETE FROM Assets WHERE Id=@Id');
    res.json({ ok: true });
  } catch (e){ console.error(e); res.status(500).json({ error: 'DB error' }); }
});

/* --------- Maintenance logs --------- */
app.get('/api/assets/:id/maintenance', ensureAuth, async (req, res) => {
  try {
    const pool = await getPool();
    const r = await pool.request().input('Id', sql.NVarChar, req.params.id)
      .query('SELECT * FROM MaintenanceLogs WHERE AssetId=@Id ORDER BY CreatedAt DESC');
    res.json(r.recordset);
  } catch (e){ console.error(e); res.status(500).json({ error: 'DB error' }); }
});

app.post('/api/assets/:id/maintenance', ensureAuth, requireRole('Admin'), async (req, res) => {
  try {
    const pool = await getPool();
    const { Note, NextDueDate } = req.body;
    await pool.request()
      .input('AssetId', sql.NVarChar, req.params.id)
      .input('Note', sql.NVarChar, Note || '')
      .input('NextDueDate', sql.Date, NextDueDate || null)
      .query('INSERT INTO MaintenanceLogs(AssetId, Note, NextDueDate) VALUES (@AssetId, @Note, @NextDueDate)');
    res.status(201).json({ ok: true });
  } catch (e){ console.error(e); res.status(500).json({ error: 'DB error' }); }
});

/* -------------------- Users Admin -------------------- */
app.get('/api/users', ensureAuth, requireRole('Admin'), async (req, res) => {
  try {
    const pool = await getPool();
    const r = await pool.request()
      .query('SELECT Oid, Email, FullName, Role, CreatedAt, UpdatedAt FROM Users ORDER BY CreatedAt DESC');
    res.json(r.recordset);
  } catch (e){ console.error(e); res.status(500).json({ error: 'DB error' }); }
});

// Create or update a user (pre-add before first login) — generates oid-00001, oid-00002, ...
app.post('/api/users', ensureAuth, requireRole('Admin'), async (req, res) => {
  try {
    const { Email, FullName, Role } = req.body;
    if (!Email) return res.status(400).json({ error: 'Email required' });
    const role = ['Admin','Manager','Employee'].includes(Role) ? Role : 'Employee';

    const pool = await getPool();
    await pool.request()
      .input('Email', sql.NVarChar, Email)
      .input('FullName', sql.NVarChar, FullName || null)
      .input('Role', sql.NVarChar, role)
      .query(`
        IF EXISTS (SELECT 1 FROM dbo.Users WHERE Email = @Email)
        BEGIN
          UPDATE dbo.Users
             SET FullName = @FullName,
                 Role     = @Role,
                 UpdatedAt = SYSUTCDATETIME()
           WHERE Email = @Email;
        END
        ELSE
        BEGIN
          -- Compute next sequential oid-00001 style code
          DECLARE @next INT = (
            SELECT ISNULL(MAX(TRY_CAST(SUBSTRING(Oid, 5, 50) AS INT)), 0)
            FROM dbo.Users
            WHERE Oid LIKE 'oid-%'
          );
          SET @next = @next + 1;

          DECLARE @oid NVARCHAR(100) =
            'oid-' + RIGHT('00000' + CAST(@next AS VARCHAR(10)), 5);

          INSERT INTO dbo.Users (Oid, Email, FullName, Role)
          VALUES (@oid, @Email, @FullName, @Role);
        END
      `);

    res.status(201).json({ ok: true });
  } catch (e) {
    console.error('[POST /api/users] DB error:', e.message, e.originalError?.info);
    res.status(500).json({ error: 'DB error' });
  }
});

// Update a user's role by Oid (Admin only)
app.put('/api/users/:oid/role', ensureAuth, requireRole('Admin'), async (req, res) => {
  try {
    const { oid } = req.params;
    const { role } = req.body; // 'Admin' | 'Manager' | 'Employee'
    if (!['Admin','Manager','Employee'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role' });
    }
    const pool = await getPool();
    await pool.request()
      .input('oid', sql.NVarChar, oid)
      .input('role', sql.NVarChar, role)
      .query('UPDATE Users SET Role=@role, UpdatedAt=SYSUTCDATETIME() WHERE Oid=@oid');
    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'DB error' });
  }
});

// Delete by email or Oid (admin only)
app.delete('/api/users', ensureAuth, requireRole('Admin'), async (req, res) => {
  try {
    const { Oid, Email } = req.body || {};
    if(!Oid && !Email) return res.status(400).json({ error: 'Provide Oid or Email' });
    const pool = await getPool();
    if (Oid) {
      await pool.request().input('oid', sql.NVarChar, Oid).query('DELETE FROM Users WHERE Oid=@oid');
    } else {
      await pool.request().input('email', sql.NVarChar, Email).query('DELETE FROM Users WHERE Email=@email');
    }
    res.json({ ok: true });
  } catch (e){ console.error(e); res.status(500).json({ error: 'DB error' }); }
});

/* -------------------- Dashboard APIs -------------------- */
// Totals for cards (assets/users/maintenance-due)
app.get('/api/stats', ensureAuth, async (req, res) => {
  try {
    const pool = await getPool();
    const rA = await pool.request().query('SELECT COUNT(*) AS AssetsCount FROM Assets');
    const rM = await pool.request().query(`
      SELECT COUNT(*) AS DueSoon
      FROM MaintenanceLogs
      WHERE NextDueDate IS NOT NULL
        AND NextDueDate <= DATEADD(day, 30, CAST(SYSUTCDATETIME() AS date))
    `);
    const rU = await pool.request().query('SELECT COUNT(*) AS UsersCount FROM Users');
    res.json({
      assets: rA.recordset[0].AssetsCount,
      maintenanceDueSoon: rM.recordset[0].DueSoon,
      users: rU.recordset[0].UsersCount
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'DB error' });
  }
});

// Recent items for tables on dashboard
app.get('/api/recent', ensureAuth, async (req, res) => {
  try {
    const pool = await getPool();
    const assets = await pool.request().query(`
      SELECT TOP 5 AssetTag, Name, Category, Status, CreatedAt
      FROM Assets
      ORDER BY CreatedAt DESC
    `);
    const users = await pool.request().query(`
      SELECT TOP 5 Oid, FullName, Email, Role, CreatedAt
      FROM Users
      ORDER BY CreatedAt DESC
    `);
    res.json({ assets: assets.recordset, users: users.recordset });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'DB error' });
  }
});

app.get('/healthz', (_, res) => res.send('ok'));

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`EAM app listening on :${port}`));
