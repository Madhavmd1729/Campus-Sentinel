import test from 'node:test';
import assert from 'node:assert/strict';
import { sameOriginWrite } from '../src/security/auth.js';

function run({ method = 'POST', host, origin, forwardedHost }) {
  const headers = { host, origin, 'x-forwarded-host': forwardedHost };
  let result;
  sameOriginWrite(
    { method, get: (name) => headers[name.toLowerCase()] },
    {},
    (error) => { result = error || null; }
  );
  return result;
}

test('accepts a write from the direct request host', () => {
  assert.equal(run({ host: 'app.example.com', origin: 'https://app.example.com' }), null);
});

test('accepts a write from the original host forwarded by a reverse proxy', () => {
  assert.equal(run({
    host: 'campus-sentinel-backend.onrender.com',
    forwardedHost: 'campus-sentinel.vercel.app',
    origin: 'https://campus-sentinel.vercel.app',
  }), null);
});

test('uses the first forwarded host when proxies append values', () => {
  assert.equal(run({
    host: 'campus-sentinel-backend.onrender.com',
    forwardedHost: 'campus-sentinel.vercel.app, edge.internal',
    origin: 'https://campus-sentinel.vercel.app',
  }), null);
});

test('rejects an unrelated write origin', () => {
  const error = run({
    host: 'campus-sentinel-backend.onrender.com',
    forwardedHost: 'campus-sentinel.vercel.app',
    origin: 'https://malicious.example',
  });
  assert.equal(error?.status, 403);
  assert.equal(error?.message, 'Cross-origin write rejected');
});

test('safe request methods bypass the write-origin check', () => {
  assert.equal(run({ method: 'GET', host: 'backend.example', origin: 'https://other.example' }), null);
});
