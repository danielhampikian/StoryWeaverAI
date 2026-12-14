// node-server/server.js
// One Express app: the story API under /api and, in production, the built React client.
const fs = require('fs');
const path = require('path');
// Load node-server/.env no matter which directory the server is started from
require('dotenv').config({ path: path.join(__dirname, '.env') });
const express = require('express');
const compression = require('compression');
const storyRoutes = require('./storyRoutes');
const { getProvider } = require('./providers');
const { createAiLimiters, createApiLimiter, securityHeaders } = require('./security');

const clientBuild = process.env.CLIENT_BUILD_DIR || path.join(__dirname, '..', 'client', 'build');
const clientIndex = path.join(clientBuild, 'index.html');

// Requests that spend from the AI provider's quota
const AI_ROUTES = ['/api/story', '/api/narrator', '/api/generateStory'];

// options: { aiLimits: { perMinute, perDay }, apiLimit: { limit }, clientBuild } (tests override these;
// in normal runs they come from RATE_LIMIT_* env vars, see .env.example)
const createApp = (options = {}) => {
  const app = express();
  const buildDir = options.clientBuild || clientBuild;
  const indexHtml = path.join(buildDir, 'index.html');
  const hasClientBuild = fs.existsSync(indexHtml);

  // Behind Heroku/Render-style proxies the client IP is in X-Forwarded-For; rate limits need it.
  // TRUST_PROXY=1 (one proxy hop) is the default in production.
  const trustProxy = process.env.TRUST_PROXY ?? (process.env.NODE_ENV === 'production' ? '1' : '0');
  app.set('trust proxy', /^\d+$/.test(trustProxy) ? Number(trustProxy) : trustProxy);
  app.disable('x-powered-by');

  app.use(securityHeaders({ indexHtmlPath: hasClientBuild ? indexHtml : null }));
  app.use(compression());

  // Story history is sent with each turn, so allow larger bodies than the 100kb default
  app.use(express.json({ limit: '1mb' }));
  // Malformed JSON gets a friendly 400 instead of an HTML stack trace
  app.use((error, req, res, next) => {
    if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'The request body was not valid JSON.' });
    if (error.type === 'entity.too.large') return res.status(413).json({ error: 'That story is too long to send in one request.' });
    return next(error);
  });

  const apiLimiters = createApiLimiter(options.apiLimit);
  if (apiLimiters.length) app.use('/api', ...apiLimiters);
  const aiLimiters = createAiLimiters(options.aiLimits);
  if (aiLimiters.length) app.use(AI_ROUTES, ...aiLimiters);

  app.use('/api', storyRoutes);
  // Unknown API routes get a JSON 404 instead of falling through to the React app
  app.use('/api', (req, res) => res.status(404).json({ error: `No API route for ${req.method} ${req.originalUrl}` }));

  // Production: serve the React build (created by `npm run build` in client/, or the root
  // heroku-postbuild script). In local development the CRA dev server on port 3000 serves the
  // client instead and proxies /api here, so this block is skipped when no build exists.
  if (hasClientBuild) {
    // Hashed files under /static never change, so browsers may cache them for a year
    app.use('/static', express.static(path.join(buildDir, 'static'), { immutable: true, maxAge: '365d' }));
    app.use(express.static(buildDir, { index: false, maxAge: '1h' }));
    // SPA fallback: any other GET that accepts HTML gets index.html so client-side routes work
    app.get('*', (req, res, next) => {
      if (!req.accepts('html')) return next();
      res.set('Cache-Control', 'no-cache');
      res.sendFile(indexHtml);
    });
  }

  // Last resort: log the error, never leak a stack trace to the browser
  app.use((error, req, res, next) => { // eslint-disable-line no-unused-vars
    console.error('Unhandled server error:', error);
    res.status(500).json({ error: 'Something went wrong on the story server.' });
  });

  app.locals.hasClientBuild = hasClientBuild;
  return app;
};

const app = createApp();
const PORT = process.env.PORT || 5000;

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server listening on port ${PORT}`);
    console.log(app.locals.hasClientBuild
      ? `Serving the React app from ${clientBuild}`
      : 'No client build found: API only (run the client dev server, or build it with "npm run build").');
    const provider = getProvider();
    console.log(`Story provider: ${provider.name}${provider.model ? ` (model: ${provider.model})` : ''}`);
    if (provider.configError) {
      console.warn(`Warning: ${provider.configError}`);
    }
  });
}

module.exports = app;
module.exports.createApp = createApp;
module.exports.clientIndex = clientIndex;
