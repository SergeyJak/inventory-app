'use strict';

const { BlockList, isIP } = require('node:net');

// Cloudflare's published proxy networks: https://www.cloudflare.com/ips/
const cloudflare = new BlockList();
for (const range of [
  '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22', '104.16.0.0/13',
  '104.24.0.0/14', '108.162.192.0/18', '131.0.72.0/22', '141.101.64.0/18',
  '162.158.0.0/15', '172.64.0.0/13', '173.245.48.0/20', '188.114.96.0/20',
  '190.93.240.0/20', '197.234.240.0/22', '198.41.128.0/17',
  '2400:cb00::/32', '2606:4700::/32', '2803:f800::/32', '2405:b500::/32',
  '2405:8100::/32', '2a06:98c0::/29', '2c0f:f248::/32',
]) {
  const [addr, bits] = range.split('/');
  cloudflare.addSubnet(addr, Number(bits), isIP(addr) === 6 ? 'ipv6' : 'ipv4');
}

function address(value) {
  if (typeof value !== 'string' || !isIP(value) || value.includes('%')) return '';
  // WHATWG serializes IPv6 to a stable, compressed representation.
  if (isIP(value) === 4) return value;
  const canonical = new URL(`http://[${value}]/`).hostname.slice(1, -1);
  const mapped = /^::ffff:([a-f0-9]+):([a-f0-9]+)$/.exec(canonical);
  if (!mapped) return canonical;
  const [high, low] = mapped.slice(1).map(part => parseInt(part, 16));
  return [high >> 8, high & 255, low >> 8, low & 255].join('.');
}

function createRateLimitClientKey({ railwayIngress = false } = {}) {
  return req => {
    const socketAddress = address(req.socket.remoteAddress);
    // Only the Railway public edge is trusted to supply X-Real-IP. Outside
    // Railway use the socket, not any client-provided forwarding headers.
    const peer = railwayIngress ? address(req.headers['x-real-ip']) || socketAddress : socketAddress;
    if (peer && cloudflare.check(peer, isIP(peer) === 6 ? 'ipv6' : 'ipv4')) {
      return address(req.headers['cf-connecting-ip']) || peer;
    }
    return peer || 'unknown';
  };
}

module.exports = { createRateLimitClientKey };
