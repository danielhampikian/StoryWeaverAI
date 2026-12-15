# StoryWeaverAI

## Overview
StoryWeaverAI is an interactive storytelling app: you step through a door, choose a premise and who comes with you, and then write the story together with an AI, one turn at a time. It uses free AI models through [OpenRouter](https://openrouter.ai) by default, has a React frontend and a Node.js (Express) backend, and includes a prompt playground so you can experiment with how the storyteller is instructed.

**Play it now:** https://danielhampikian.github.io/StoryWeaverAI/ is the free, template-driven web edition. It runs entirely in your browser (no account, no server, no AI key), using the hand-written openings and the built-in storyteller. It's a web page, not a native app install. StoryWeaverAI is an individual developer's game made with AI.

### Features
- **Start in one tap**: a hand-written dilemma (a named character, three choices, an explicit consequence) is ready on the first screen. Press **Begin a dream now** and your first choice lands instantly; set up your own story whenever you like
- **Rewind**: any move you made can be rewound to try another path
- **Keep it on this device (opt-in)**: after you've seen what a choice did, you're asked once whether to keep the story in this browser. Next visit, **Pick up where you left off** or **Erase it**. Nothing is stored until you say yes, nothing leaves the device, and the game still plays if storage is blocked
- Turn-by-turn interactive stories: pick one of three suggested choices or type your own move
- **Vesper**, a dream-world companion who talks with you while the storyteller writes. Answer her questions and your details ("threads") get woven into the next scene
- **A living cast with hand-drawn-by-code portraits**: every character, including ones the story introduces on the fly, gets a little portrait generated on your device (no image AI, no extra requests). Give anyone a new look, write them out, summon more companions of any variety, change Vesper's guise, or switch the whole cast between four art styles
- **The dream field**: a living fluid / flame-fractal background that ripples when you touch it and surges while the AI is dreaming
- **The Loom**: an instrument invented for this app. Draw across ten threads of light to play notes that are always in tune, record a looping phrase, and let the loop's mood score the story
- A readable, scrolling story transcript with copy and download (.txt)
- Prompt settings panel: edit the system prompt, model and temperature, and see the exact last request sent
- Each passage shows which provider and model wrote it (including free-model fallbacks)
- Free by default: OpenRouter free models, or an offline mock storyteller that needs no key at all

### Local testing:
- clone this repo and install (if needed) node
- cd to node-server directory and run: npm install, then: npm start (or node server.js). The API listens on port 5000 and logs which storyteller is active.
- in a separate terminal, cd to client directory and run: npm install, then: npm start (requests to /api are proxied to port 5000)
- with no .env file the server uses the free mock storyteller, so the whole app works without any API key.
- run the tests with npm test in node-server (local fakes only, never calls a real AI service) and in client.
- to run a second copy next to the first, pick other ports: `PORT=5055 npm start` in node-server, and `PORT=3055 API_PROXY_TARGET=http://localhost:5055 npm start` in client. `MOCK_DELAY_MS=3000` makes the mock storyteller take its time so you can try the waiting experience.

### Production (one server, one port)
In production the Node server also serves the built React app, so everything runs as a single service:
```
npm run build   # from the repo root: installs node-server and client, then builds client/build
npm start       # serves the app and the API on PORT (default 5000)
```
Open http://localhost:5000. Any path that isn't `/api/...` gets the React app, so reloads and deep links work.

**Security:** in production the server sends strict security headers (via helmet), including a Content-Security-Policy that only allows this site (the fonts are self-hosted); the React build's inline startup script is allowed by its exact hash. Story, continue and narrator requests are rate limited per visitor (12 per minute and 200 per day by default) so a stranger can't burn through your free AI quota, and other API calls get a looser flood limit. Tune them with `RATE_LIMIT_PER_MINUTE`, `RATE_LIMIT_PER_DAY` and `RATE_LIMIT_API_PER_MINUTE` (see `node-server/.env.example`). Behind a proxy such as Heroku, `TRUST_PROXY=1` (the production default) lets the limits see real visitor addresses. Request bodies are size-capped (1 MB) and validated, and provider errors reach the reader as friendly messages without leaking keys or stack traces.

**Deploying (e.g. Heroku):** the root `package.json` and `Procfile` are set up for it. Create the app, set the config vars (`AI_PROVIDER=openrouter` and `OPENROUTER_API_KEY`, see below), and push. Heroku runs `heroku-postbuild` (the build above) and then `npm start`. Any Node host works the same way: run `npm run build`, then `npm start`, and set `PORT` and the provider variables in its environment instead of a `.env` file.

### Real AI stories for free with OpenRouter (recommended)
1. Create a free account at [openrouter.ai](https://openrouter.ai), open **Keys**, and create a key.
2. Copy `node-server/.env.example` to `node-server/.env` and set `OPENROUTER_API_KEY=` to your key. Never commit `.env` (it is gitignored).
3. Restart the server. It picks OpenRouter automatically and logs `Story provider: openrouter`.

The default model is a free one (`google/gemma-4-31b-it:free`). When a free model is busy, the server automatically tries the fallback models listed in `OPENROUTER_FALLBACK_MODELS`, and the passage shows which model actually answered. A model that answered "busy" (or "not found") rests for a minute or so, and later requests go to the models that are answering first, so you don't spend requests re-hitting the same wall. Free accounts get about 20 requests per minute and 50 requests per day (1000 per day after buying $10 of credits); the app shows a clear message when you hit a limit. You can change the model in `.env` (`OPENROUTER_MODEL`) or per turn in the Prompt settings panel; any model id ending in `:free` from [openrouter.ai/models](https://openrouter.ai/models) works.

### Free web edition (no server)
`npm run build:static` in `client/` builds `client/build-static/`, a self-contained copy of the game that needs no server or key: the story engine (the same mock storyteller, prompts and character tables as the server, copied in by `scripts/sync-engine.js`) runs in the browser. It makes no `/api` or third-party requests.
- All asset paths are relative, so it works at any subpath (it is deployed at `/StoryWeaverAI/` on GitHub Pages). There is no service worker.
- Hashed files under `static/` can be cached forever; don't long-cache `index.html`, `manifest.json` or `asset-manifest.json`.
- The fonts (Bricolage Grotesque and Literata) are self-hosted under the SIL Open Font License; the build copies their licenses to `licenses/` and writes `CREDITS.txt`. Keep both when you redeploy.
- To try it locally, serve the folder with any static file server, e.g. `npx serve client/build-static`.

### Privacy and feedback
- The bookmark is one slot in this browser's `localStorage` (keys start with `sw.`). **Erase it** removes it; on a shared phone, decline the offer or erase when you're done.
- After your second move there's an optional link to the public feedback thread ([#6](https://github.com/danielhampikian/StoryWeaverAI/issues/6)). It's a plain link: no story text, choices or settings are attached, and the app has no analytics.
- On phones that support it, a small **Add to home screen** hint appears after you've played a little; dismissing it is remembered.

### How to play
1. On the first screen, press **Begin a dream now** to jump into tonight's dilemma, or **write your own beginning**: say where the story begins (or leave it blank to be surprised) and set **Companions**, **Strangeness** (creativity, which also sets the temperature) and **Emotional weather**.
2. If you wrote your own, press **Cross the threshold**. While the storyteller writes the opening scene you're in the Between: touch the water to make it sing, and talk to Vesper. When the scene is ready, step in (if you were busy, it waits for you behind an **Enter the scene** button).
3. Click a choice, or write your own move and press **Step forward** (Enter also works; Shift+Enter adds a new line). **Rewind · try another path** under any of your moves takes the story back to just before it.
4. Use **Copy** or **Download .txt** to keep your story, and **New story** to start again.

### Vesper and the Loom
- **Vesper** asks small questions while you wait: a sound that feels safe, a name, a fear, a secret one of your characters keeps. Your answer becomes a *thread* that rides along with the next story request, and the passage it lands in is marked "Woven in". You can remove a waiting thread before it's sent. Ask Vesper a question (end it with `?`) and she answers without weaving it in. Her replies are instant and local; tick **Vesper dreams aloud** to have the AI answer in her voice too (each reply uses one free request).
- **The Loom** sits at the bottom of the story. Drag across the threads (or press A S D F G H J K L ;) to play. Every thread is on the chosen scale (Dawn, Dusk, Tide, Strange), so nothing sounds wrong. Press **Record a loop**, play a phrase, and it repeats, rippling the water each time. With **Let the loop score the story** on, a few words describing your loop's mood (e.g. "slow, low, dusky") go to the storyteller as the scene's soundtrack. Mute, volume and Hide are right there; sound only starts after you touch something.

### Your cast
The row of portraits under the story title is your cast. Vesper comes first, then everyone in the story, then **+ Summon**.
- **Click a portrait** to manage that companion: **New look** redraws them (same character, new face), **Write out** sends them out of the story in the next scene (**Cancel** or **Call back** undoes it), and Vesper can change **guise** (moth, owl, fox, lantern spirit) or **rest** if you'd rather play in quiet.
- **+ Summon** asks for 1 to 3 new companions of a variety you choose (human, robot, alien, animal, mutant, spirit, fae, "any", or "different from who's here"). Names come instantly from the server, free. They show a dashed outline until the next scene, when the storyteller writes them in.
- When the storyteller introduces someone new on its own, they join the cast with a fresh portrait automatically.
- **Portrait style** switches everyone between Portrait, Ink, Sigil and Bloom. Your choice, and Vesper's look, are remembered on this device.
- Exports list only the cast still in the story.

### How it works
- **Server (`node-server/`)**: Express app. `storyRoutes.js` handles `/api/story/start`, `/api/story/continue`, `/api/narrator` and `/api/config`, and in production `server.js` also serves `client/build`.
- **Prompts (`node-server/prompts.js`)**: every piece of text the AI sees lives here. It holds the default system prompt, the opening and continuation instructions, how threads and loop moods are phrased for the storyteller, Vesper's persona, and the parser that pulls the suggested choices out of a reply. Edit this file to change the storyteller's voice.
- **Providers (`node-server/providers/`)**: one small module per AI service with the same `generateStory` interface. OpenRouter, Hugging Face, Ollama, OpenAI and other OpenAI-compatible services share one chat-completions client. On OpenRouter, when a free model is rate limited or down, the next model in `OPENROUTER_FALLBACK_MODELS` is tried. The mock provider writes template stories offline.
- **Client (`client/src/`)**: `App.js` is the state machine (door → Between → story) and holds the story history, which it sends with each request so the server stays stateless.
- **First play (`client/src/opening/`, `keep/`, `engine/`)**:
  - `openings.js` holds the hand-written dilemmas. Each has three choices with an authored consequence, so the first turn is instant and free; later turns go to the storyteller. Each opening and consequence also carries a few *motifs* (the bell, the great lamp…) that ride along in `setup.motifs`, so the storyteller keeps returning to the opening's world instead of drifting into generic scenes.
  - `keep/bookmark.js` is the opt-in, versioned bookmark (it validates what it reads and survives blocked storage); `install.js` and `KeepCards.js` are the install hint and the feedback link.
  - `engine/api.js` sends requests to the server, or, in the static edition or when the server can't be reached, to `localEngine.js`, which runs the same story routes in the browser.
- **Client dream pieces**:
  - `dream/` holds the shared `FlowField` (where the swirls are and how strong) and `DreamField`, which renders it as a WebGL fluid simulation. It falls back to 2D canvas glows, or to a still frame with reduced motion.
  - `loom/` holds the scales and loop recorder (`loom.js`), the Web Audio synth (`loomEngine.js`), and `dreamController.js`, which couples sound and water both ways: notes stir the fluid, swirling water makes notes shimmer, the fluid's energy swells a drone, and the music's loudness pulses the field.
  - `companion/` holds Vesper's local dialogue (`vesper.js`) and chat panel.
- **Cast and portraits (`client/src/cast/`)**:
  - `avatar.js` draws every portrait as an SVG string. A character's name, type and traits are hashed into a seed for a small random-number generator, so the same character always gets the same face; **New look** just bumps a spin counter that changes the seed. The type picks the silhouette (robot, animal, spirit and so on), the traits pick the expression, and the story's mood tints the backdrop. The four art styles reuse the same shapes with different line, fill and texture treatments.
  - `cast.js` is the pure cast state machine: who's on stage, arriving or leaving, plus respin, dismiss, recall, summon and `applyTurn`, which settles changes once the storyteller has written a scene and adds any newcomers it introduced.
  - `Roster.js` is the portrait strip and its management cards; `Portrait.js` turns an SVG into a memoized `<img>`.
  - On the server, the storyteller is asked to end each passage with a `NEW CHARACTERS:` section naming anyone new (`Name | what they are | personality`); `prompts.js` parses it out of the prose, and the mock storyteller writes the same section so the whole loop works offline. Pending arrivals and departures are sent with the next continue request and phrased for the model in `prompts.js`. `/api/cast/summon` picks new names and traits locally, so summoning costs no AI requests.
- **Security (`node-server/security.js`)**: helmet headers with a hash-pinned CSP, plus the per-IP rate limits that protect your AI key.

### Playing with prompts
- Open **Prompt settings** (on either screen) to edit the system prompt, choose a model, or set a temperature. Changes apply from the next turn, and **Last request sent** shows exactly what the model received.
- The built-in prompt templates live in one file, `node-server/prompts.js`: the default system prompt, the instructions for the opening and each continuation, and the parser that pulls the suggested choices out of the reply.
- The server sends the system prompt, the opening turn, and the most recent turns as chat messages, so long stories stay coherent without growing the request forever.
### Other AI providers (free options)
OpenRouter is the recommended setup, but you can switch storytellers: copy `node-server/.env.example` to `node-server/.env`, set `AI_PROVIDER` and the variables for that provider, then restart the server. The server logs which provider is active when it starts. Other options, from free to paid:

1. **`mock`** (default): offline, template-based stories built from your chosen characters, creativity and emotional variance. No key, no cost.
2. **Hosted free tiers** via `openai-compatible` (set `OPENAI_COMPAT_BASE_URL`, `OPENAI_COMPAT_API_KEY`, `OPENAI_COMPAT_MODEL`):
   - **OpenRouter**: free account, models whose ids end in `:free` (rate limited).
   - **Groq**: free plan with per-model rate limits.
   - **Google Gemini**: free tier for some models through its OpenAI-compatible endpoint.
   - Example configs for each are in `.env.example`. Free-tier terms change often, so check each provider's current limits.
3. **`huggingface`**: Hugging Face Inference Providers (`HF_TOKEN`, `HF_MODEL`, default `meta-llama/Llama-3.1-8B-Instruct`). Free HF accounts no longer include monthly inference credits (PRO includes $2/month), so this is only free if you have credits.
4. **`ollama`**: runs open models on your own machine for free. Install [Ollama](https://ollama.com), run `ollama pull llama3.2`, then set `AI_PROVIDER=ollama`. Needs a reasonably capable computer.
5. **`openai`** / **`anthropic`**: paid API credits required (`OPENAI_API_KEY` / `ANTHROPIC_API_KEY`).

Notes:
- GitHub Models was retired in July 2026, so it is not an option.
- The Claude model you use inside GitHub Copilot can't be called from this app. Claude is only available here through Anthropic's paid API.
