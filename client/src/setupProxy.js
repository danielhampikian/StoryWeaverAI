// Dev-only: forwards /api requests from the React dev server to the Node server.
// The target defaults to port 5000; set API_PROXY_TARGET to run a second copy on other ports,
// e.g. API_PROXY_TARGET=http://localhost:5055 PORT=3055 npm start
const { createProxyMiddleware } = require('http-proxy-middleware');

module.exports = function setupProxy(app) {
  app.use('/api', createProxyMiddleware({
    target: process.env.API_PROXY_TARGET || 'http://localhost:5000',
    changeOrigin: true,
    pathRewrite: (path) => (path.startsWith('/api') ? path : `/api${path}`)
  }));
};
