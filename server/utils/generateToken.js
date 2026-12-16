import jwt from 'jsonwebtoken';
import crypto from 'crypto';

const getAccessSecret = () => process.env.JWT_SECRET || 'parkease_access_secret_dev_key_2026';
const getRefreshSecret = () => process.env.JWT_REFRESH_SECRET || 'parkease_refresh_secret_dev_key_2026';

export const generateAccessToken = (user) => {
  return jwt.sign(
    { id: user._id, role: user.role },
    getAccessSecret(),
    { expiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m' }
  );
};

export const generateRefreshToken = (user) => {
  return jwt.sign(
    { id: user._id, role: user.role, jti: crypto.randomUUID() },
    getRefreshSecret(),
    { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d' }
  );
};

export const verifyAccessToken = (token) => {
  return jwt.verify(token, getAccessSecret());
};

export const verifyRefreshToken = (token) => {
  return jwt.verify(token, getRefreshSecret());
};

export const hashToken = (token) => {
  return crypto.createHash('sha256').update(token).digest('hex');
};
