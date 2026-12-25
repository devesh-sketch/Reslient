const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'rural-edelivery-dev-secret-2026';

function signPartnerToken(partner) {
  return jwt.sign(
    {
      role: 'partner',
      id: partner.id,
      partnerCode: partner.partner_code,
      phone: partner.phone,
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

function signSenderToken(account) {
  return jwt.sign(
    {
      role: 'sender',
      id: account.id,
      userCode: account.user_code,
      accountType: account.account_type,
      phone: account.phone,
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';

  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please log in.' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.partner = decoded;
    return next();
  } catch {
    return res.status(401).json({ error: 'Session expired or invalid token. Please log in again.' });
  }
}

function requireSenderAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';

  if (!token) {
    return res.status(401).json({ error: 'Please log in with your Dealer/Customer User ID.' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (decoded.role !== 'sender') {
      return res.status(401).json({ error: 'Invalid sender session.' });
    }
    req.sender = decoded;
    return next();
  } catch {
    return res.status(401).json({ error: 'Session expired. Please log in again.' });
  }
}

function optionalSenderAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (token) {
    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      if (decoded.role === 'sender') {
        req.sender = decoded;
      }
    } catch {
      // ignore invalid optional token
    }
  }
  return next();
}

module.exports = {
  JWT_SECRET,
  signPartnerToken,
  signSenderToken,
  requireAuth,
  requireSenderAuth,
  optionalSenderAuth,
};
