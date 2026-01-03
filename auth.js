// auth.js
const express = require('express');
const { Issuer, generators } = require('openid-client');
const cfg = require('./config');

const router = express.Router();
let client;

// Build OIDC client once
async function getClient() {
  if (client) return client;
  const issuer = await Issuer.discover(`https://login.microsoftonline.com/${cfg.tenantId}/v2.0`);
  client = new issuer.Client({
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
    redirect_uris: [cfg.appUrl + cfg.redirectPath],
    response_types: ['code'],
  });
  return client;
}

// GET /auth/login
router.get('/login', async (req, res, next) => {
  try {
    const c = await getClient();

    // Generate PKCE + state/nonce and keep them in the SESSION
    const codeVerifier = generators.codeVerifier();
    const codeChallenge = generators.codeChallenge(codeVerifier);
    const state = generators.state();
    const nonce = generators.nonce();

    req.session.pkce = { codeVerifier, state, nonce, ts: Date.now() };

    const url = c.authorizationUrl({
      scope: 'openid profile email offline_access',
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
      state,
      nonce,
    });

    res.redirect(url);
  } catch (e) {
    next(e);
  }
});

// GET /auth/callback
router.get('/callback', async (req, res, next) => {
  try {
    const c = await getClient();

    // Read back the values we stored at /auth/login
    const pkce = req.session.pkce;
    if (!pkce || !pkce.state) {
      return res.status(400).send('Missing login state. Please start again.');
    }

    // Parse params from the incoming request
    const params = c.callbackParams(req);

    // IMPORTANT: Pass state + nonce + code_verifier in the checks object
    const tokenSet = await c.callback(
      cfg.appUrl + cfg.redirectPath,
      params,
      { state: pkce.state, nonce: pkce.nonce, code_verifier: pkce.codeVerifier }
    );

    // Optional: userinfo (email/name)
    const userinfo = await c.userinfo(tokenSet.access_token);

    // Establish session for your app
    req.session.user = {
      name: userinfo.name || userinfo.preferred_username || 'User',
      email: userinfo.email || userinfo.preferred_username,
      sub: userinfo.sub,
    };

    // Cleanup
    delete req.session.pkce;

    // Go to app
    res.redirect('/app/');
  } catch (e) {
    next(e);
  }
});

// GET /auth/logout
router.get('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/'));
});

module.exports = router;
