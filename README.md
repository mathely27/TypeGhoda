# Gallop Type — 3D Sprint

A typing-powered 3D horse race with animated horses and jockeys, a long racecourse, a mouse/touch orbit camera, shared multiplayer on Vercel and Supabase, CPU rivals, looping arcade BGM, and keystroke sound effects.

## Run

Node.js 20.12 or newer is required.

```sh
cd /Users/mathely/mathely/chotu.task1
npm start
```

Open http://localhost:3000. `PORT=3001 npm start` uses another port. The browser-ready Three.js files and horse model are bundled in `public/`, so there is no build or install step for playing. Run `npm ci` if you want to restore development dependencies from scratch.

## Supabase setup

Copy `.env.example` to `.env` and enter your project's `SUPABASE_URL` and `SUPABASE_SECRET_KEY`. Use the server secret key from Supabase API Keys; it stays on the Node server. Run the complete `supabase/schema.sql`, then `supabase/migrations/002_serverless_live.sql` in Supabase → SQL Editor → New query. Restart `npm start` after changing `.env`. `.env` is excluded from Git; `.env.example` contains placeholders only.

For public HTTPS hosting set `COOKIE_SECURE=1`. Configure the same environment variables on the Node host. Supabase stores accounts, sessions, friendships, requests and shared live game state. Vercel handles short authenticated API requests; no persistent game process or additional realtime service is needed.

## Login screen

Choose NEW PLAYER once to create a username and password, then LOGIN on later visits. There is no email or password complexity rule; `123` works. Usernames must be nonempty and unique, with case-insensitive matching. Passwords are checked on every login and stored as salted scrypt hashes. An HttpOnly session cookie keeps the player logged in for seven days, including across server restarts. The player button logs out so another account can log in.

Profiles made before database login was added were display names only. Create a real account once; previous local profiles had no saved password to migrate.

## Viewing game accounts in Supabase

Open **Table Editor → public → players** to see registered usernames, creation dates and `password_hash`. **Authentication → Users** stays empty because this game uses its own username/password login, rather than Supabase Auth. Passwords are stored as one-way scrypt hashes; the original password cannot be displayed.

Run `supabase/view-accounts.sql` in SQL Editor to list game accounts and saved, unexpired login sessions. It contains only SELECT queries and needs no database migration. Session rows describe saved logins, not whether a player is currently online. No credentials or session-token hashes are exposed to game clients.

## Race

Choose FRIENDS or CPU, 2/3/4/8 racers, and a difficulty. A race has a 2-second countdown and exactly 30 seconds of racing. FRIENDS opens invitations to registered friends; CPU starts a race against the computer. Unused slots in a friends race are filled with CPUs.

There is **no automatic movement**:

- A horse starts stationary and accelerates only through correct typing.
- Even a few correct letters earn a beginner-friendly pace; faster typing and combos still earn more speed. The longer paddock accommodates the higher pace throughout the 30-second race.
- Correct consecutive letters build a speed boost.
- When typing stops, speed falls to zero within 0.9 seconds of the last input.
- A wrong character immediately locks that horse's position and triggers a short braking animation. It remains stopped until the correct highlighted character is typed. Backspace does not bypass the error lock.
- Each rival moves according to its own input, errors, pace, and combo. The 3D positions use actual race distance, not elapsed-time animation. Larger spatial gaps and gap values in the standings make the differences visible.
- Buffered race snapshots smooth movement between updates, including delayed packets. Walk and Gallop blend with visible travel so leg cycles continue smoothly through acceleration and braking.

Each race shuffles a fresh passage from a difficulty-specific sentence bank. All players in a room receive the same passage, with enough text for a full 30-second race. The endless text ribbon slides from right to left as you type. Type the gold character; red means you must fix the current character. Copy/paste is disabled. The racer who has traveled farthest when the 30-second timer ends wins. The long course is scenery for a timed sprint, so crossing its far end is not required.

Easy CPUs target 40–65 WPM. Medium targets 60 WPM and Hard 70 WPM, with individual pace variation of about ±10%, different starts, rhythm variations, and independent mistakes. CPUs can win; fast, accurate human typing can beat them. A disconnect replaces that rider with a CPU so everyone else can finish.

## Friends and invitations

Open the Friends button in the header. Enter your friend’s registered game username and click Add. Unknown usernames show an error and do not create a player or request. Your friend opens Friends and accepts the request. Both players can then see each other as Online, Racing, In party, or Offline. Requests can be declined or cancelled, and requests to offline players are waiting when they next log in.

To race together, select a difficulty and field size, then click Invite next to an online friend. The friend clicks Join. The host starts the race from the party card or the RACE TOGETHER button. All party members receive the same countdown, course, opponents, and results; unused slots are filled with CPUs. Only the host changes race settings or starts a party race. A race waits for joined players to finish loading the 3D game. Invitations expire after 60 seconds. Leaving transfers hosting to the next player; disconnecting updates presence automatically.

Both players use the same game URL. On one computer, use separate browser profiles or a private window to log into different accounts; regular tabs share the same login cookie. On the same Wi-Fi, friends can also open `http://<server-computer-LAN-IP>:3000` while the local server is running.

Accounts, friend requests, parties, invitations and race inputs are shared through the existing Supabase database. Requests can reach different Vercel instances and continue the same game. Online presence uses heartbeats; normally closing a tab disconnects immediately, while an abrupt disconnect expires within 45 seconds. Live race records are cleaned after one day. The old `data/social.json` is not used by the production server.

## Camera and audio

Drag the track with the left mouse button, or one finger on a phone, to orbit. Scroll or pinch to zoom. Right-drag or two-finger movement pans. Reset view returns to the player-follow camera. All racers follows and frames the field, including racers far ahead or behind. Manual orbit orientation is preserved while the camera follows the race.

The single music-note button toggles both background music and sound effects. Audio starts after the first interaction, as required by browsers. The original synthesized soundtrack loops continuously; effects cover typing, completed words, mistakes, combos, countdowns, hoofbeats, UI clicks, and wins/losses. No audio downloads are needed.

The mobile layout adapts to narrow screens and reserves room for the typing slot when a software keyboard opens. WebGL and a modern browser are required for the 3D scene. The pixel fonts come from Google Fonts when online, with system fallbacks offline.

## Multiplayer and Vercel deployment

Only the existing Vercel and Supabase services are used. No additional account, SDK, socket provider, or paid host is required by the code. Accept/decline responses include the updated friends list directly, without waiting for a second refresh request. Request buttons show progress immediately and block duplicate submissions. The Friends dialog polls more frequently while open; Vercel functions run near the existing Sydney Supabase database to reduce database round-trip latency. The browser sends short authenticated sync requests, not a long-lived SSE connection. Lobby updates use approximately one request a second; during a race, snapshots refresh after each response plus 120ms. The renderer interpolates between snapshots. This approach uses Vercel requests and Supabase database traffic; existing plan quotas still apply.

The Supabase `game_live_state` table contains a shared lobby and independent race documents. Version-checked database writes prevent concurrent instances from losing each other's changes. Race creation and removing its party are atomic. Typing is batched with sequence numbers; retries do not duplicate letters. The server replays the same deterministic 25ms simulation from stored inputs, so server restarts and different workers produce consistent positions and results. CPU movement and the 30-second finish do not depend on a background timer. This is intended for a small game; a heavily populated global lobby would need partitioning.

To update an existing project:

1. Run `supabase/migrations/002_serverless_live.sql` once in the existing Supabase SQL Editor. It preserves accounts/friendships and adds the shared state table plus server-only database functions.
2. Push the current source, including `api/game.js`, `vercel.json`, and `scripts/build.mjs`, to the connected GitHub repo.
3. Keep `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, and `COOKIE_SECURE=1` in Vercel's Production environment variables. Never prefix the server key with `NEXT_PUBLIC_` or copy it into `public/`.
4. Use Vercel's Other framework preset and let `vercel.json` supply the build command and output directory. Redeploy, then refresh the game in both players' browsers.

`vercel.json` builds only public files into `dist/` and routes `/api/*` to the stateless Node handler. `npm start` uses the same handler for local development. The migration must be applied before the new client connects. Login remains username/password with no email or complexity rules.

For a local test, sign in to two accounts using separate browser profiles/private windows, add each other as friends, accept the request and invite the other player. `npm test` includes two independent Node processes that alternate every request against a shared test database, covering the failure that previously appeared as “Reconnect to the game.”

## Assets and development

The horse is Quaternius's CC0 animated model with its Walk, Gallop and Idle clips. The jockey meshes, riding motion, 3D course and scenery, music, and effects are project code. Model provenance and license links are in `public/assets/CREDITS.md`; Three.js's MIT license is in `public/vendor/THREE-LICENSE.txt`.

`npm run dev` runs the server in watch mode. `npm test` checks typing physics, stationary and idle states, error locks and recovery, independent competition, difficulty targets, shared friend races, CPU fill, disconnect substitution, the exact 30-second finish, password verification, persisted sessions, unknown-player rejection, authenticated API access, persistent friendships, friend-request responses, presence, party invitations, invite expiry, host transfer, and shared friend races.

Race start controls show STARTING immediately and ignore duplicate clicks until the request completes. Players waiting in an accepted party check for the shared race every 200ms after each response. Race metadata travels with the lobby snapshot, avoiding a second database fetch to discover the race; the start response includes the first countdown snapshot. Countdown timing begins after the lobby has loaded, so a slow initial read does not consume the countdown.
