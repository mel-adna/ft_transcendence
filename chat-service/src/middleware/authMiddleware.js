const socketAuthUseCase = require('../application/socket/SocketAuthUseCase');
const socketServer = require('../infrastructure/socket/SocketServer');
const extractAccessToken = require('./authCookie');

const allowedOrigin = process.env.CLIENT_URL ?? 'https://localhost:8443';

async function authMiddleware(req, res, next) {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    if (req.headers.origin !== allowedOrigin) {
      return res.status(403).json({
        error: 'Invalid request origin',
      });
    }
  }

  const token = extractAccessToken(req.headers.cookie);

  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: missing token' });
  }

  try {
    req.user = await socketAuthUseCase.execute({ token }, { clientIp: req.headers['x-real-ip'] ?? req.ip });
    if (req.user.svRaised) socketServer.disconnectStaleSessions(req.user.id, req.user.sv);
    req.user.token = token;
    next();
  } catch (err) {
    if (err.message === 'AUTH_AUTHORITY_UNAVAILABLE') {
      return res.status(503).json({ error: 'AUTH_AUTHORITY_UNAVAILABLE' });
    }
    if (err.message?.startsWith('AUTH_')) {
      return res.status(401).json({ error: `Unauthorized: ${err.message}` });
    }
    console.error('[authMiddleware]', err);
    return res.status(500).json({ error: 'INTERNAL_ERROR' });
  }
}

module.exports = authMiddleware;
