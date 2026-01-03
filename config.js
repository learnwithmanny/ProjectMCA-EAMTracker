require('dotenv').config();

const required = [
  'TENANT_ID','CLIENT_ID','CLIENT_SECRET','APP_URL','REDIRECT_PATH',
  'SESSION_SECRET','SQL_SERVER','SQL_DATABASE','SQL_USER','SQL_PASSWORD'
];

required.forEach(k => {
  if(!process.env[k]) console.warn(`[WARN] Missing env var: ${k}`);
});

module.exports = {
  tenantId: process.env.TENANT_ID,
  clientId: process.env.CLIENT_ID,
  clientSecret: process.env.CLIENT_SECRET,
  appUrl: process.env.APP_URL,
  redirectPath: process.env.REDIRECT_PATH || '/auth/callback',
  sessionSecret: process.env.SESSION_SECRET,
  sql: {
    server: process.env.SQL_SERVER,
    database: process.env.SQL_DATABASE,
    user: process.env.SQL_USER,
    password: process.env.SQL_PASSWORD,
    options: { encrypt: (process.env.SQL_ENCRYPT || 'true') === 'true' }
  }
};
