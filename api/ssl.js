import net from 'net';
import tls from 'tls';
import middleware from './_common/middleware.js';

// Bound the TLS handshake, as in tls-connection.js: a host that stalls it
// otherwise leaves the promise unsettled and the socket open indefinitely
const HANDSHAKE_TIMEOUT = 4000;

// Name each certificate in the chain, from the site's own up to its root
const getChain = (cert) => {
  const chain = [];
  for (let c = cert; c?.subject && !chain.includes(c); c = c.issuerCertificate) chain.push(c);
  return chain.map(({ subject }) => subject.CN || subject.O || '');
};

const sslHandler = async (urlString) => {
  const parsedUrl = new URL(urlString);
  const options = {
    host: parsedUrl.hostname,
    port: parsedUrl.port || 443,
    ...(net.isIP(parsedUrl.hostname) ? {} : { servername: parsedUrl.hostname }),
    rejectUnauthorized: false,
  };

  return new Promise((resolve, reject) => {
    // Settle at most once, whichever of connect/timeout/error happens first
    let settled = false;
    const settle = (fn, arg) => {
      if (settled) return;
      settled = true;
      fn(arg);
    };
    const socket = tls.connect(options, () => {
      const cert = socket.getPeerCertificate(true);
      if (!cert || Object.keys(cert).length === 0) {
        socket.destroy();
        settle(reject, new Error('No certificate presented by the server'));
        return;
      }
      const { raw, issuerCertificate, ...certData } = cert;
      settle(resolve, {
        ...certData,
        chain: getChain(cert),
        isValid: socket.authorized,
        authError: socket.authorizationError || null,
      });
      socket.end();
    });
    socket.setTimeout(HANDSHAKE_TIMEOUT);
    socket.once('timeout', () => {
      socket.destroy();
      settle(reject, new Error('SSL handshake timed-out'));
    });
    socket.once('error', (e) => {
      socket.destroy();
      settle(reject, new Error(`SSL connection failed: ${e.reason || e.message}`));
    });
  });
};

export const handler = middleware(sslHandler);
export default handler;
