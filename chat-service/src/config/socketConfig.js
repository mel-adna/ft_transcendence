const CLIENT_ORIGIN = process.env.CLIENT_URL ?? 'https://localhost:8443';

module.exports = {
  cors: {
    origin: CLIENT_ORIGIN,
    methods: ['GET', 'POST'],
    credentials: true,
  },
  allowRequest: (req, callback) => {
    const origin = req.headers.origin;

    const allowed = origin
      ? origin === CLIENT_ORIGIN
      : req.headers['sec-fetch-site'] === 'same-origin';

    callback(null, allowed);
  },
  transports: ['websocket', 'polling'],
  pingTimeout: parseInt(process.env.SOCKET_PING_TIMEOUT ?? '60000', 10),
  pingInterval: parseInt(process.env.SOCKET_PING_INTERVAL ?? '25000', 10),
  maxHttpBufferSize: parseInt(process.env.SOCKET_MAX_BUFFER ?? '102400', 10),
  connectionStateRecovery: {
    maxDisconnectionDuration: 2 * 60 * 1000,
    skipMiddlewares: false,
  },
  maxConnections: parseInt(process.env.SOCKET_MAX_CONNECTIONS ?? '1000', 10),
};
