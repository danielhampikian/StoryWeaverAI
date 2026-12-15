// Builds the self-contained "static edition": the whole game as plain files, no server and no AI key.
// Every story turn is written in the browser by the same free template storyteller the server's
// mock provider uses (copied in by sync-engine.js), so it can be hosted on GitHub Pages or any
// static host, at the domain root or under a subpath such as /StoryWeaverAI/.
//
//   PUBLIC_URL=.              asset URLs are relative, so the folder works at any path
//   BUILD_PATH=build-static   keeps it apart from the normal server build in client/build
//   REACT_APP_EDITION=static  the client never calls /api and says it is the free edition
//
// Usage (from client/): npm run build:static   -> client/build-static/
const { spawnSync } = require('child_process');
const path = require('path');

const env = {
  ...process.env,
  PUBLIC_URL: '.',
  BUILD_PATH: 'build-static',
  REACT_APP_EDITION: 'static',
  GENERATE_SOURCEMAP: 'false'
};

const bin = path.join(__dirname, '..', 'node_modules', 'react-scripts', 'bin', 'react-scripts.js');
const result = spawnSync(process.execPath, [bin, 'build'], {
  cwd: path.join(__dirname, '..'),
  env,
  stdio: 'inherit'
});
process.exit(result.status === null ? 1 : result.status);
