
SET NOCOUNT ON;

/* ----------------------- Users ----------------------- */
IF NOT EXISTS (
  SELECT 1 FROM sys.objects
  WHERE object_id = OBJECT_ID(N'[dbo].[Users]') AND type = N'U'
)
BEGIN
  CREATE TABLE [dbo].[Users](
    [Id]        INT IDENTITY(1,1) NOT NULL,
    [Oid]       NVARCHAR(100) NULL,         -- will be set after first login, keep NULL for pre-added users
    [Email]     NVARCHAR(256) NOT NULL,
    [FullName]  NVARCHAR(256) NULL,
    [Role]      NVARCHAR(50)  NOT NULL CONSTRAINT DF_Users_Role DEFAULT ('Employee'),
    [CreatedAt] DATETIME2     NOT NULL CONSTRAINT DF_Users_CreatedAt DEFAULT (SYSUTCDATETIME()),
    [UpdatedAt] DATETIME2     NULL,
    CONSTRAINT PK_Users_Id PRIMARY KEY ([Id])
  );

  CREATE UNIQUE INDEX UX_Users_Email ON [dbo].[Users]([Email]);
  CREATE INDEX IX_Users_Oid       ON [dbo].[Users]([Oid]);
  CREATE INDEX IX_Users_CreatedAt ON [dbo].[Users]([CreatedAt]);
END
ELSE
BEGIN
  /* ---- Migrations / guards if table already exists ---- */

  -- Ensure Oid is nullable
  IF EXISTS (
    SELECT 1 FROM sys.columns
    WHERE object_id = OBJECT_ID('dbo.Users') AND name='Oid' AND is_nullable = 0
  )
  BEGIN
    ALTER TABLE dbo.Users ALTER COLUMN Oid NVARCHAR(100) NULL;
  END

  -- Ensure Id identity column exists
  IF NOT EXISTS (
    SELECT 1 FROM sys.columns
    WHERE object_id = OBJECT_ID('dbo.Users') AND name='Id'
  )
  BEGIN
    ALTER TABLE dbo.Users ADD Id INT IDENTITY(1,1) NOT NULL;
  END

  -- Ensure a primary key exists (prefer on Id)
  IF NOT EXISTS (
    SELECT 1 FROM sys.key_constraints
    WHERE parent_object_id = OBJECT_ID('dbo.Users') AND [type] = 'PK'
  )
  BEGIN
    ALTER TABLE dbo.Users ADD CONSTRAINT PK_Users_Id PRIMARY KEY (Id);
  END

  -- Ensure Role default
  IF NOT EXISTS (
    SELECT 1 FROM sys.default_constraints
    WHERE parent_object_id = OBJECT_ID('dbo.Users')
      AND name = 'DF_Users_Role'
  )
  BEGIN
    ALTER TABLE dbo.Users ADD CONSTRAINT DF_Users_Role DEFAULT ('Employee') FOR [Role];
  END

  -- Ensure CreatedAt default
  IF NOT EXISTS (
    SELECT 1 FROM sys.default_constraints
    WHERE parent_object_id = OBJECT_ID('dbo.Users')
      AND name = 'DF_Users_CreatedAt'
  )
  BEGIN
    ALTER TABLE dbo.Users ADD CONSTRAINT DF_Users_CreatedAt DEFAULT (SYSUTCDATETIME()) FOR [CreatedAt];
  END

  -- Ensure unique index on Email
  IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name='UX_Users_Email' AND object_id = OBJECT_ID('dbo.Users')
  )
  BEGIN
    CREATE UNIQUE INDEX UX_Users_Email ON dbo.Users(Email);
  END

  -- Helpful non-unique indexes (no-op if already created with same name)
  IF NOT EXISTS (
    SELECT 1 FROM sys.indexes WHERE name='IX_Users_Oid' AND object_id=OBJECT_ID('dbo.Users')
  ) CREATE INDEX IX_Users_Oid ON dbo.Users(Oid);

  IF NOT EXISTS (
    SELECT 1 FROM sys.indexes WHERE name='IX_Users_CreatedAt' AND object_id=OBJECT_ID('dbo.Users')
  ) CREATE INDEX IX_Users_CreatedAt ON dbo.Users(CreatedAt);
END

/* ----------------------- Assets ---------------------- */
IF NOT EXISTS (
  SELECT 1 FROM sys.objects
  WHERE object_id = OBJECT_ID(N'[dbo].[Assets]') AND type = N'U'
)
BEGIN
  CREATE TABLE [dbo].[Assets](
    [Id]            NVARCHAR(50)  NOT NULL PRIMARY KEY,
    [AssetTag]      NVARCHAR(100) NOT NULL,
    [Name]          NVARCHAR(200) NOT NULL,
    [Category]      NVARCHAR(100) NULL,
    [OwnerEmail]    NVARCHAR(256) NULL,   -- no FK to Users to keep flexibility (guests/external)
    [Department]    NVARCHAR(100) NULL,
    [PurchaseDate]  DATE          NULL,
    [WarrantyExpiry]DATE          NULL,
    [Status]        NVARCHAR(50)  NOT NULL CONSTRAINT DF_Assets_Status DEFAULT ('In Use'),
    [CreatedAt]     DATETIME2     NOT NULL CONSTRAINT DF_Assets_CreatedAt DEFAULT (SYSUTCDATETIME()),
    [UpdatedAt]     DATETIME2     NULL
  );

  CREATE INDEX IX_Assets_AssetTag  ON dbo.Assets(AssetTag);
  CREATE INDEX IX_Assets_CreatedAt ON dbo.Assets(CreatedAt);
END

/* ------------------- MaintenanceLogs ----------------- */
IF NOT EXISTS (
  SELECT 1 FROM sys.objects
  WHERE object_id = OBJECT_ID(N'[dbo].[MaintenanceLogs]') AND type = N'U'
)
BEGIN
  CREATE TABLE [dbo].[MaintenanceLogs](
    [Id]         INT IDENTITY(1,1) PRIMARY KEY,
    [AssetId]    NVARCHAR(50)  NOT NULL,
    [Note]       NVARCHAR(1000) NULL,
    [NextDueDate]DATE          NULL,
    [CreatedAt]  DATETIME2     NOT NULL CONSTRAINT DF_Maint_CreatedAt DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT FK_Maint_Asset FOREIGN KEY (AssetId)
      REFERENCES dbo.Assets(Id) ON DELETE CASCADE
  );

  CREATE INDEX IX_Maint_AssetId     ON dbo.MaintenanceLogs(AssetId);
  CREATE INDEX IX_Maint_NextDueDate ON dbo.MaintenanceLogs(NextDueDate);
END



PRINT 'EAM schema ensured.';
