// node-server/server.js
// One Express app: the story API under /api and, in production, the built React client.
const fs = require('fs');
const path = require('path');
// Load node-server/.env no matter which directory the server is started from
require('dotenv').config({ path: path.join(__dirname, '.env') });
const express = require('express');
const storyRoutes = require('./storyRoutes');
const { getProvider } = require('./providers');

const app = express();

// Story history is sent with each turn, so allow larger bodies than the 100kb default
app.use(express.json({ limit: '1mb' }));

app.use('/api', storyRoutes);
// Unknown API routes get a JSON 404 instead of falling through to the React app
app.use('/api', (req, res) => res.status(404).json({ error: `No API route for ${req.method} ${req.originalUrl}` }));

// Production: serve the React build (created by `npm run build` in client/, or the root
// heroku-postbuild script). In local development the CRA dev server on port 3000 serves the
// client instead and proxies /api here, so this block is skipped when no build exists.
const clientBuild = process.env.CLIENT_BUILD_DIR || path.join(__dirname, '..', 'client', 'build');
const hasClientBuild = fs.existsSync(path.join(clientBuild, 'index.html'));
if (hasClientBuild) {
    app.use(express.static(clientBuild, { index: false, maxAge: '1h' }));
    // SPA fallback: any other GET that accepts HTML gets index.html so client-side routes work
    app.get('*', (req, res, next) => {
        if (!req.accepts('html')) return next();
        res.set('Cache-Control', 'no-cache');
        res.sendFile(path.join(clientBuild, 'index.html'));
    });
}

const PORT = process.env.PORT || 5000;

if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`Server listening on port ${PORT}`);
        console.log(hasClientBuild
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