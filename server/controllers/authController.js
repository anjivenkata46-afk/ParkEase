import User from '../models/User.js';
import {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  hashToken,
} from '../utils/generateToken.js';

const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const issueTokenPair = async (user) => {
  const accessToken = generateAccessToken(user);
  const refreshToken = generateRefreshToken(user);

  const now = new Date();
  user.refreshTokens = (user.refreshTokens || [])
    .filter((rt) => rt.expiresAt > now)
    .slice(-4); // keep at most 5 active sessions

  user.refreshTokens.push({
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
  });

  await user.save();

  return { accessToken, refreshToken };
};

export const registerUser = async (req, res, next) => {
  const { name, email, password, phone } = req.body;

  try {
    if (!name || !email || !password) {
      res.status(400);
      throw new Error('Please provide name, email, and password');
    }

    const userExists = await User.findOne({ email: email.toLowerCase().trim() });
    if (userExists) {
      res.status(400);
      throw new Error('An account with this email already exists');
    }

    const user = await User.create({
      name,
      email,
      password,
      phone: phone || '',
      role: 'user',
    });

    const { accessToken, refreshToken } = await issueTokenPair(user);

    res.status(201).json({
      success: true,
      message: 'User registered successfully',
      data: {
        _id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        accessToken,
        refreshToken,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const loginUser = async (req, res, next) => {
  const { email, password } = req.body;

  try {
    if (!email || !password) {
      res.status(400);
      throw new Error('Please provide email and password');
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user || !(await user.comparePassword(password))) {
      res.status(401);
      throw new Error('Invalid email or password');
    }

    const { accessToken, refreshToken } = await issueTokenPair(user);

    res.json({
      success: true,
      message: 'Login successful',
      data: {
        _id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        accessToken,
        refreshToken,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const refreshAccessToken = async (req, res, next) => {
  const { refreshToken } = req.body;

  try {
    if (!refreshToken) {
      res.status(401);
      throw new Error('Refresh token is required');
    }

    let decoded;
    try {
      decoded = verifyRefreshToken(refreshToken);
    } catch {
      res.status(401);
      throw new Error('Invalid or expired refresh token');
    }

    const user = await User.findById(decoded.id);
    if (!user) {
      res.status(401);
      throw new Error('User not found');
    }

    const incomingHash = hashToken(refreshToken);
    const now = new Date();
    const matched = user.refreshTokens.find(
      (rt) => rt.tokenHash === incomingHash && rt.expiresAt > now
    );

    if (!matched) {
      // Possible token reuse or revoked token -> invalidate all sessions for safety
      user.refreshTokens = [];
      await user.save();
      res.status(401);
      throw new Error('Refresh token revoked or reused. Please log in again.');
    }

    // Rotate refresh token
    user.refreshTokens = user.refreshTokens.filter((rt) => rt.tokenHash !== incomingHash);
    const tokens = await issueTokenPair(user);

    res.json({
      success: true,
      message: 'Token refreshed successfully',
      data: {
        _id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const logoutUser = async (req, res, next) => {
  try {
    const { refreshToken } = req.body || {};
    if (refreshToken) {
      try {
        const decoded = verifyRefreshToken(refreshToken);
        const user = await User.findById(decoded.id);
        if (user) {
          const incomingHash = hashToken(refreshToken);
          user.refreshTokens = user.refreshTokens.filter((rt) => rt.tokenHash !== incomingHash);
          await user.save();
        }
      } catch {
        // Ignore invalid refresh token on logout
      }
    }

    res.json({
      success: true,
      message: 'Logged out successfully',
    });
  } catch (error) {
    next(error);
  }
};

export const getUserProfile = async (req, res, next) => {
  try {
    res.json({
      success: true,
      message: 'Profile retrieved successfully',
      data: req.user,
    });
  } catch (error) {
    next(error);
  }
};

export const updateUserProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      res.status(404);
      throw new Error('User not found');
    }

    if (req.body.name) user.name = req.body.name.trim();
    if (req.body.phone !== undefined) user.phone = req.body.phone.trim();
    if (req.body.password) {
      if (req.body.password.length < 6) {
        res.status(400);
        throw new Error('Password must be at least 6 characters');
      }
      user.password = req.body.password;
    }

    await user.save();

    res.json({
      success: true,
      message: 'Profile updated successfully',
      data: user.toJSON(),
    });
  } catch (error) {
    next(error);
  }
};

export const listCustomersAdmin = async (req, res, next) => {
  try {
    const users = await User.find({ role: 'user' })
      .select('_id name email phone')
      .sort({ name: 1 });
    res.json({
      success: true,
      data: users,
    });
  } catch (error) {
    next(error);
  }
};
