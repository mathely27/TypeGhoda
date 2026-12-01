# Gallop Type — 3D Sprint

A typing-powered 3D horse race with animated horses and jockeys, a long racecourse, a mouse/touch orbit camera, live multiplayer, CPU rivals, looping arcade BGM, and keystroke sound effects.

## Run

Node.js 20.12 or newer is required.

```sh
cd /Users/mathely/mathely/chotu.task1
npm start
```

Open http://localhost:3000. `PORT=3001 npm start` uses another port. The browser-ready Three.js files and horse model are bundled in `public/`, so there is no build or install step for playing. Run `npm ci` if you want to restore development dependencies from scratch.

## Supabase setup

Copy `.env.example` to `.env` and enter your project's `SUPABASE_URL` and `SUPABASE_SECRET_KEY`. Use the server secret key from Supabase API Keys; it stays on the Node server. Run the complete `supabase/schema.sql` in Supabase → SQL Editor → New query. Restart `npm start` after changing `.env`. `.env` is excluded from Git; `.env.example` contains placeholders only.

For public HTTPS hosting set `COOKIE_SECURE=1`. Configure the same environment variables on the Node host. Supabase stores accounts, sessions, friendships and requests; the Node server still coordinates live races and invitations.

## Login screen

Choose NEW PLAYER once to create a username and password, then LOGIN on later visits. There is no email or password complexity rule; `123` works. Usernames must be nonempty and unique, with case-insensitive matching. Passwords are checked on every login and stored as salted scrypt hashes. An HttpOnly session cookie keeps the player logged in for seven days, including across server restarts. The player button logs out so another account can log in.

Profiles made before database login was added were display names only. Create a real account once; previous local profiles had no saved password to migrate.

## Race

Choose FRIENDS or CPU, 2/3/4/8 racers, and a difficulty. A race has a 2-second countdown and exactly 10 seconds of racing. FRIENDS opens invitations to registered friends; CPU starts a race against the computer. Unused slots in a friends race are filled with CPUs.

There is **no automatic movement**:

- A horse starts stationary and accelerates only through correct typing.
- Correct consecutive letters build a speed boost.
- When typing stops, speed falls to zero within 0.9 seconds of the last input.
- A wrong character immediately locks that horse's position and triggers a short braking animation. It remains stopped until the correct highlighted character is typed. Backspace does not bypass the error lock.
- Each rival moves according to its own input, errors, pace, and combo. The 3D positions use actual race distance, not elapsed-time animation. Larger spatial gaps and gap values in the standings make the differences visible.

The endless text ribbon slides from right to left as you type. Type the gold character; red means you must fix the current character. Copy/paste is disabled. The racer who has traveled farthest when the 10-second timer ends wins. The long course is scenery for a timed sprint, so crossing its far end is not required.

Easy CPUs target 40–65 WPM. Medium targets 60 WPM and Hard 70 WPM, with individual pace variation of about ±10%, different starts, rhythm variations, and independent mistakes. CPUs can win; fast, accurate human typing can beat them. A disconnect replaces that rider with a CPU so everyone else can finish.

## Friends and invitations

Open the Friends button in the header. Enter your friend’s registered game username and click Add. Unknown usernames show an error and do not create a player or request. Your friend opens Friends and accepts the request. Both players can then see each other as Online, Racing, In party, or Offline. Requests can be declined or cancelled, and requests to offline players are waiting when they next log in.

To race together, select a difficulty and field size, then click Invite next to an online friend. The friend clicks Join. The host starts the race from the party card or the RACE TOGETHER button. All party members receive the same countdown, course, opponents, and results; unused slots are filled with CPUs. Only the host changes race settings or starts a party race. A race waits for joined players to finish loading the 3D game. Invitations expire after 60 seconds. Leaving transfers hosting to the next player; disconnecting updates presence automatically.

Both players must connect to the **same running server**. On one computer, use separate browser profiles or a private window to log into different accounts; regular tabs share the same login cookie. On the same Wi-Fi, friends should open `http://<server-computer-LAN-IP>:3000` rather than their own localhost. Internet friends need a publicly hosted server; this project has not been deployed publicly.

Friend relationships and pending requests persist in Supabase across server restarts. Accounts and sessions also persist there. Parties, presence, invitations and races are live state and end when the Node server restarts. The old `data/social.json` is not used by the production server.

## Camera and audio

Drag the track with the left mouse button, or one finger on a phone, to orbit. Scroll or pinch to zoom. Right-drag or two-finger movement pans. Reset view returns to the player-follow camera. All racers follows and frames the field, including racers far ahead or behind. Manual orbit orientation is preserved while the camera follows the race.

The single music-note button toggles both background music and sound effects. Audio starts after the first interaction, as required by browsers. The original synthesized soundtrack loops continuously; effects cover typing, completed words, mistakes, combos, countdowns, hoofbeats, UI clicks, and wins/losses. No audio downloads are needed.

The mobile layout adapts to narrow screens and reserves room for the typing slot when a software keyboard opens. WebGL and a modern browser are required for the 3D scene. The pixel fonts come from Google Fonts when online, with system fallbacks offline.

## Multiplayer

For a local test, sign in to two accounts using separate browser profiles/private windows, add each other as friends, accept the request, and invite the other player. For two devices on the same Wi-Fi, open `http://<server-computer-LAN-IP>:3000`. The server binds to all interfaces by default; `HOST=127.0.0.1 npm start` restricts it to this computer.

Internet multiplayer requires deploying this Node server on a host that supports persistent HTTP/SSE connections. All players must use the same running Node server for live races and presence. A shared Supabase database alone does not synchronize live races between separate Node processes. This local project has not been deployed publicly.

## Deploy the current server

This game's active clients, parties and races live in one Node process. Deploy the whole app as a single Node web service so SSE and subsequent typing/friend requests reach that same process. The current implementation is not designed for independent serverless function instances or horizontal scaling. Supabase persists accounts and friendships but does not replace the live game server.

A `render.yaml` Blueprint is included. Push the current source to the repository, then in Render select New → Blueprint, connect this repository, and enter `SUPABASE_URL` and `SUPABASE_SECRET_KEY` privately when prompted. The configuration uses `npm ci`, `npm start`, a free Node service, and secure HTTPS cookies. For manual New → Web Service setup, use those same commands and set `COOKIE_SECURE=1`. The game is served from the resulting Render URL; all friends should use that URL.

Render's free service sleeps after 15 minutes without traffic and can take about a minute to wake. Server restarts clear live parties and races; saved Supabase accounts and friend requests remain. An always-running instance can be selected separately if needed.

The Vercel deployment must not be assumed current merely because local files changed. Verify that `/api/auth/session` returns a JSON 401 when logged out, not a 404. The browser Friends panel now shows an error and retry action if the server never supplies a friends list.

## Assets and development

The horse is Quaternius's CC0 animated model with its Gallop and Idle clips. The jockey meshes, riding motion, 3D course and scenery, music, and effects are project code. Model provenance and license links are in `public/assets/CREDITS.md`; Three.js's MIT license is in `public/vendor/THREE-LICENSE.txt`.

`npm run dev` runs the server in watch mode. `npm test` checks typing physics, stationary and idle states, error locks and recovery, independent competition, difficulty targets, shared friend races, CPU fill, disconnect substitution, the exact 10-second finish, password verification, persisted sessions, unknown-player rejection, authenticated API access, persistent friendships, friend-request responses, presence, party invitations, invite expiry, host transfer, and shared friend races.
