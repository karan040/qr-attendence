const jwt = require('jsonwebtoken');
const { getRow } = require('../config/database');

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';

// Verify JWT token
const authenticateToken = async (req, res, next) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

    if (!token) {
      return res.status(401).json({ 
        success: false, 
        message: 'Access token required' 
      });
    }

    const decoded = jwt.verify(token, JWT_SECRET);
    
    // Get user from database
    const user = await getRow('SELECT id, email, name, role, phone, profile_image, location, bio FROM users WHERE id = ?', [decoded.userId]);
    
    if (!user) {
      return res.status(401).json({ 
        success: false, 
        message: 'Invalid token - user not found' 
      });
    }

    req.user = user;
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ 
        success: false, 
        message: 'Token expired' 
      });
    }
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({ 
        success: false, 
        message: 'Invalid token' 
      });
    }
    return res.status(500).json({ 
      success: false, 
      message: 'Authentication error' 
    });
  }
};

// Check if user is organizer
const requireOrganizer = (req, res, next) => {
  if (req.user.role !== 'organizer') {
    return res.status(403).json({ 
      success: false, 
      message: 'Access denied - Organizer role required' 
    });
  }
  next();
};

// Check if user is attendee
const requireAttendee = (req, res, next) => {
  if (req.user.role !== 'attendee') {
    return res.status(403).json({ 
      success: false, 
      message: 'Access denied - Attendee role required' 
    });
  }
  next();
};

// Optional authentication (for public routes)
const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (token) {
      const decoded = jwt.verify(token, JWT_SECRET);
      const user = await getRow('SELECT id, email, name, role FROM users WHERE id = ?', [decoded.userId]);
      if (user) {
        req.user = user;
      }
    }
    next();
  } catch (error) {
    // Continue without authentication
    next();
  }
};

// Rate limiting for specific routes
const createRateLimiter = (windowMs, max) => {
  const attempts = new Map();
  
  return (req, res, next) => {
    const key = req.ip || req.connection.remoteAddress;
    const now = Date.now();
    const windowStart = now - windowMs;
    
    if (!attempts.has(key)) {
      attempts.set(key, []);
    }
    
    const userAttempts = attempts.get(key);
    const recentAttempts = userAttempts.filter(timestamp => timestamp > windowStart);
    
    if (recentAttempts.length >= max) {
      return res.status(429).json({
        success: false,
        message: 'Too many requests, please try again later'
      });
    }
    
    recentAttempts.push(now);
    attempts.set(key, recentAttempts);
    next();
  };
};

module.exports = {
  authenticateToken,
  requireOrganizer,
  requireAttendee,
  optionalAuth,
  createRateLimiter,
  JWT_SECRET
}; 