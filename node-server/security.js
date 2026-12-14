// Production hardening shared by server.js: security headers and API rate limits.
//
// Rate limits exist to protect the AI key. A free OpenRouter key allows about 50 requests a day,
// so one visitor hammering "Step forward" (or a bot) could use up everyone's quota. Story and
// narrator requests get a tight per-IP budget; cheap endpoints (config, summoning names) a looser one.
const crypto = require('crypto');
const fs = require('fs');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');

const envInt = (name, fallback) => {
  const value = Number.parseInt(process.env[name], 10);
  return Number.isFinite(value) && value >= 0 ? value : fallback;
};

const limitMessage = (what) => ({
  error: `Too many ${what} from this device. Take a breath, let the story settle, and try again in a minute.`
});

// AI-backed endpoints: each request spends from the provider quota.
// Defaults: 12 per minute and 200 per day per IP; RATE_LIMIT_PER_MINUTE=0 turns limiting off.
const createAiLimiters = ({
  perMinute = envInt('RATE_LIMIT_PER_MINUTE', 12),
  perDay = envInt('RATE_LIMIT_PER_DAY', 200)
} = {}) => {
  if (perMinute === 0) return [];
  const limiters = [rateLimit({
    windowMs: 60 * 1000,
    limit: perMinute,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: limitMessage('story requests')
  })];
  if (perDay > 0) {
    limiters.push(rateLimit({
      windowMs: 24 * 60 * 60 * 1000,
      limit: perDay,
      standardHeaders: false,
      legacyHeaders: false,
      message: { error: 'This device has reached today\'s story limit for this server. It resets within a day.' }
    }));
  }
  return limiters;
};

// Everything else under /api (config, summoning names): generous, just stops floods
const createApiLimiter = ({ limit = envInt('RATE_LIMIT_API_PER_MINUTE', 120) } = {}) => {
  if (limit === 0) return [];
  return [rateLimit({
    windowMs: 60 * 1000,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: limitMessage('requests')
  })];
};

// Create React App inlines a tiny runtime <script> in index.html. Instead of allowing every inline
// script ('unsafe-inline'), hash the ones in the actual build so only those exact scripts can run.
const inlineScriptHashes = (indexHtmlPath) => {
  try {
    const html = fs.readFileSync(indexHtmlPath, 'utf8');
    return [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)]
      .map(match => match[1])
      .filter(code => code.trim())
      .map(code => `'sha256-${crypto.createHash('sha256').update(code).digest('base64')}'`);
  } catch {
    return [];
  }
};

// Security headers. The CSP allows only this origin plus Google Fonts (the two typefaces);
// the story API is same-origin, and avatars are inline SVG, so nothing else is needed.
const securityHeaders = ({ indexHtmlPath } = {}) => helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", ...(indexHtmlPath ? inlineScriptHashes(indexHtmlPath) : [])],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
      imgSrc: ["'self'", 'data:', 'blob:'],
      connectSrc: ["'self'"],
      mediaSrc: ["'self'", 'blob:'],
      workerSrc: ["'self'", 'blob:'],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      // Off so a production build can also be tried over plain http://localhost; hosts like Heroku add HTTPS
      upgradeInsecureRequests: null
    }
  },
  // The Loom uses Web Audio and the dream field WebGL; neither needs cross-origin isolation
  crossOriginEmbedderPolicy: false
});

module.exports = { createAiLimiters, createApiLimiter, securityHeaders, inlineScriptHashes };
