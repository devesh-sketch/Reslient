const { randomUUID } = require('node:crypto');
const jwt = require('jsonwebtoken');
const { queryOne, execute } = require('../db');

const JWT_SECRET = process.env.JWT_SECRET || 'rural-edelivery-dev-secret-2026';

async function issuePartnerSession(partner) {
  const sid = randomUUID();
  await execute('UPDATE partners SET active_session_id = ? WHERE id = ?', sid, partner.id);
  return jwt.sign(
    {
      role: 'partner',
      id: partner.id,
      partnerCode: partner.partner_code,
      phone: partner.phone,
      sid,
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

async function issueSenderSession(account) {
  const sid = randomUUID();
  await execute('UPDATE sender_accounts SET active_session_id = ? WHERE id = ?', sid, account.id);
  return jwt.sign(
    {
      role: 'sender',
      id: account.id,
      userCode: account.user_code,
      accountType: account.account_type,
      phone: account.phone,
      sid,
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

async function clearPartnerSession(partnerId) {
  await execute("UPDATE partners SET active_session_id = '' WHERE id = ?", partnerId);
}

async function clearSenderSession(senderId) {
  await execute("UPDATE sender_accounts SET active_session_id = '' WHERE id = ?", senderId);
}

async function verifyActiveSessionToken(token, tableName, expectedRole, defaultExpiredMsg) {
  let decoded;
  try {
    decoded = jwt.verify(token, JWT_SECRET);
  } catch {
    const err = new Error(defaultExpiredMsg);
    err.status = 401;
    err.code = 'INVALID_TOKEN';
    throw err;
  }

  if (decoded.role !== expectedRole) {
    const err = new Error(`Invalid ${expectedRole} session.`);
    err.status = 401;
    err.code = 'INVALID_ROLE';
    throw err;
  }

  const row = await queryOne(`SELECT active_session_id FROM ${tableName} WHERE id = ?`, decoded.id);
  if (!row || !row.active_session_id || !decoded.sid || row.active_session_id !== decoded.sid) {
    const err = new Error('Logged out because this account was signed in on another device.');
    err.status = 401;
    err.code = 'SESSION_REPLACED';
    throw err;
  }

  return decoded;
}

function verifyPartnerToken(token) {
  return verifyActiveSessionToken(
    token,
    'partners',
    'partner',
    'Session expired or invalid token. Please log in again.'
  );
}

function verifySenderToken(token) {
  return verifyActiveSessionToken(
    token,
    'sender_accounts',
    'sender',
    'Session expired. Please log in again.'
  );
}

async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';

  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please log in.' });
  }

  try {
    req.partner = await verifyPartnerToken(token);
    return next();
  } catch (err) {
    return res.status(err.status || 401).json({ error: err.message, code: err.code });
  }
}

async function requireSenderAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';

  if (!token) {
    return res.status(401).json({ error: 'Please log in with your Dealer/Customer User ID.' });
  }

  try {
    req.sender = await verifySenderToken(token);
    return next();
  } catch (err) {
    return res.status(err.status || 401).json({ error: err.message, code: err.code });
  }
}

async function optionalSenderAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (token) {
    try {
      req.sender = await verifySenderToken(token);
    } catch {
      // ignore invalid optional token
    }
  }
  return next();
}

module.exports = {
  JWT_SECRET,
  issuePartnerSession,
  issueSenderSession,
  clearPartnerSession,
  clearSenderSession,
  verifyPartnerToken,
  verifySenderToken,
  requireAuth,
  requireSenderAuth,
  optionalSenderAuth,
};
