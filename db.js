const sql = require('mssql');
const cfg = require('./config');

let pool;

async function getPool(){
  if(pool) return pool;
  pool = await sql.connect({
    server: cfg.sql.server.replace('tcp:','').split(',')[0],
    database: cfg.sql.database,
    user: cfg.sql.user,
    password: cfg.sql.password,
    options: { encrypt: cfg.sql.options.encrypt, enableArithAbort: true }
  });
  return pool;
}

module.exports = { sql, getPool };
