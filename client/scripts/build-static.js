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
const fs = require('fs');
const path = require('path');

const client = path.join(__dirname, '..');
const out = path.join(client, 'build-static');

// The fonts are self-hosted, so their SIL Open Font License must travel with the files
// that ship them. Copied from the lockfile-pinned packages, never rewritten.
const FONT_LICENSES = [
  ['@fontsource-variable/bricolage-grotesque', 'LICENSE-bricolage-grotesque.txt'],
  ['@fontsource-variable/literata', 'LICENSE-literata.txt']
];

const writeNotices = () => {
  // The default description promises an AI co-author; this edition's storyteller is a local template.
  const indexPath = path.join(out, 'index.html');
  const html = fs.readFileSync(indexPath, 'utf8');
  const described = html.replace(/(<meta name="description" content=")[^"]*(")/,
    '$1StoryWeaver, free web edition: step through the door and write your own story one choice at a time. Runs in your browser with a built-in template storyteller; no account or AI service.$2');
  if (described === html) throw new Error('index.html has no meta description to rewrite');
  fs.writeFileSync(indexPath, described);

  const dir = path.join(out, 'licenses');
  fs.mkdirSync(dir, { recursive: true });
  for (const [pkg, name] of FONT_LICENSES) {
    fs.copyFileSync(path.join(client, 'node_modules', pkg, 'LICENSE'), path.join(dir, name));
  }
  fs.writeFileSync(path.join(out, 'CREDITS.txt'), [
    'StoryWeaver: a free interactive story game by an individual developer (github.com/danielhampikian), made with AI assistance.',
    'Source: https://github.com/danielhampikian/StoryWeaverAI',
    'Fonts: Bricolage Grotesque and Literata, SIL Open Font License 1.1 (see licenses/).',
    ''
  ].join('\n'));
};

const env = {
  ...process.env,
  PUBLIC_URL: '.',
  BUILD_PATH: 'build-static',
  REACT_APP_EDITION: 'static',
  GENERATE_SOURCEMAP: 'false'
};

const bin = path.join(client, 'node_modules', 'react-scripts', 'bin', 'react-scripts.js');
const result = spawnSync(process.execPath, [bin, 'build'], { cwd: client, env, stdio: 'inherit' });
if (result.status === 0) writeNotices();
process.exit(result.status === null ? 1 : result.status);
