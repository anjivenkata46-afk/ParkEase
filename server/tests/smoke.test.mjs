import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import app from '../app.js';
import {
  generateAccessToken,
  generateRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  hashToken,
} from '../utils/generateToken.js';
import {
  haversineDistanceKm,
  generateBookingCode,
  generateBookingQR,
} from '../utils/parkingHelpers.js';

test('JWT access and refresh tokens sign, verify, and hash properly', () => {
  const mockUser = { _id: '507f1f77bcf86cd799439011', role: 'user' };
  const access = generateAccessToken(mockUser);
  const refresh = generateRefreshToken(mockUser);

  const decodedAccess = verifyAccessToken(access);
  const decodedRefresh = verifyRefreshToken(refresh);

  assert.equal(decodedAccess.id, mockUser._id);
  assert.equal(decodedAccess.role, 'user');
  assert.equal(decodedRefresh.id, mockUser._id);
  assert.ok(decodedRefresh.jti);
  assert.equal(hashToken(refresh).length, 64);
});

test('Haversine distance and QR pass generation work as expected', async () => {
  // MG Road to Cubbon Park ~1.5 km
  const km = haversineDistanceKm(12.9756, 77.6066, 12.9763, 77.5929);
  assert.ok(km > 1.0 && km < 2.5, `Expected ~1.5km, got ${km}`);

  const code = generateBookingCode();
  assert.match(code, /^PK-[A-F0-9]{6}$/);

  const { qrToken, qrCodeDataUrl } = await generateBookingQR(code);
  assert.ok(qrToken.startsWith(`PARKEASE:${code}:`));
  assert.ok(qrCodeDataUrl.startsWith('data:image/png;base64,'));
});

test('Express API health and auth guard endpoints respond accurately', async () => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.success, true);
    assert.equal(healthJson.status, 'ok');

    const unauthRes = await fetch(`${baseUrl}/api/reservations/my`);
    assert.equal(unauthRes.status, 401);
    const unauthJson = await unauthRes.json();
    assert.equal(unauthJson.success, false);

    const adminUnauthRes = await fetch(`${baseUrl}/api/analytics/overview`);
    assert.equal(adminUnauthRes.status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
