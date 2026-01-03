function ensureAuth(req, res, next){
  if(req.session && req.session.user) return next();
  return res.status(401).json({ error: 'Unauthorized' });
}

function requireRole(role){
  return (req, res, next) => {
    const roles = (req.session && req.session.roles) || ['Employee'];
    if(roles.includes(role)) return next();
    return res.status(403).json({ error: 'Forbidden' });
  };
}

module.exports = { ensureAuth, requireRole };
