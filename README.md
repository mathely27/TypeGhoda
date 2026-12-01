# Gallop Type — 3D Sprint

A typing-powered 3D horse race with animated horses and jockeys, a long racecourse, a mouse/touch orbit camera, live multiplayer, CPU rivals, looping arcade BGM, and keystroke sound effects.

## Run

Node.js 20 or newer is required.

```sh
cd /Users/mathely/mathely/chotu.task1
npm start
```

Open http://localhost:3000. `PORT=3001 npm start` uses another port. The browser-ready Three.js files and horse model are bundled in `public/`, so there is no build or install step for playing. Run `npm ci` if you want to restore development dependencies from scratch.

## Login screen

The first screen asks only for a username and password. Any values are accepted, including short passwords such as `123`; neither field has format, length, or required-field validation. This is a local game profile screen, without account verification, email, or terms. Only the username is remembered in this browser; the password is never saved or sent to the server. The player button in the header returns to the login screen to switch names. Friends and pending requests are saved on this game server, linked to your username. Use distinct usernames for different players; the simple login does not verify ownership of a username.

## Race

Choose ONLINE or VS CPU, 2/3/4/8 racers, and a difficulty. A race has a 2-second countdown and exactly 10 seconds of racing. Online mode matches riders on the same server, difficulty, and field size; after 2.5 seconds the remaining slots are filled with CPUs. VS CPU starts the countdown immediately.

There is **no automatic movement**:

- A horse starts stationary and accelerates only through correct typing.
- Correct consecutive letters build a speed boost.
- When typing stops, speed falls to zero within 0.9 seconds of the last input.
- A wrong character immediately locks that horse's position and triggers a short braking animation. It remains stopped until the correct highlighted character is typed. Backspace does not bypass the error lock.
- Each rival moves according to its own input, errors, pace, and combo. The 3D positions use actual race distance, not elapsed-time animation. Larger spatial gaps and gap values in the standings make the differences visible.

The endless text ribbon slides from right to left as you type. Type the gold character; red means you must fix the current character. Copy/paste is disabled. The racer who has traveled farthest when the 10-second timer ends wins. The long course is scenery for a timed sprint, so crossing its far end is not required.

Easy CPUs target 40–65 WPM. Medium targets 60 WPM and Hard 70 WPM, with individual pace variation of about ±10%, different starts, rhythm variations, and independent mistakes. CPUs can win; fast, accurate human typing can beat them. A disconnect replaces that rider with a CPU so everyone else can finish.

## Friends and invitations

Open the Friends button in the header. Enter your friend’s game username and click Add. Your friend opens Friends and accepts the request. Both players can then see each other as Online, Racing, In party, or Offline. Requests can be declined or cancelled, and requests to offline players are waiting when they next log in.

To race together, select a difficulty and field size, then click Invite next to an online friend. The friend clicks Join. The host starts the race from the party card or the RACE TOGETHER button. All party members receive the same countdown, course, opponents, and results; unused slots are filled with CPUs. Only the host changes race settings or starts a party race. A race waits for joined players to finish loading the 3D game. Invitations expire after 60 seconds. Leaving transfers hosting to the next player; disconnecting updates presence automatically.

Both players must connect to the **same running server**. On one computer, use separate tabs with distinct usernames. On the same Wi-Fi, friends should open `http://<server-computer-LAN-IP>:3000` rather than their own localhost. Internet friends need a publicly hosted server; this project has not been deployed publicly.

Friend relationships and requests persist in `data/social.json` across server restarts. That directory is excluded from Git. `GAME_SOCIAL_FILE` selects another data file for tests or a separate instance. Parties, presence, and race invites are live state and end when the server restarts. Passwords are still not stored or verified.

## Camera and audio

Drag the track with the left mouse button, or one finger on a phone, to orbit. Scroll or pinch to zoom. Right-drag or two-finger movement pans. Reset view returns to the player-follow camera. All racers follows and frames the field, including racers far ahead or behind. Manual orbit orientation is preserved while the camera follows the race.

The single music-note button toggles both background music and sound effects. Audio starts after the first interaction, as required by browsers. The original synthesized soundtrack loops continuously; effects cover typing, completed words, mistakes, combos, countdowns, hoofbeats, UI clicks, and wins/losses. No audio downloads are needed.

The mobile layout adapts to narrow screens and reserves room for the typing slot when a software keyboard opens. WebGL and a modern browser are required for the 3D scene. The pixel fonts come from Google Fonts when online, with system fallbacks offline.

## Multiplayer

For a local test, open multiple tabs, choose the same difficulty and field size, and start ONLINE mode within 2.5 seconds. For two devices on the same Wi-Fi, open `http://<server-computer-LAN-IP>:3000`. The server binds to all interfaces by default; `HOST=127.0.0.1 npm start` restricts it to this computer.

Internet multiplayer requires deploying this Node server on a host that supports persistent HTTP/SSE connections. This local project does not include public hosting or a global matchmaking network.

## Assets and development

The horse is Quaternius's CC0 animated model with its Gallop and Idle clips. The jockey meshes, riding motion, 3D course and scenery, music, and effects are project code. Model provenance and license links are in `public/assets/CREDITS.md`; Three.js's MIT license is in `public/vendor/THREE-LICENSE.txt`.

`npm run dev` runs the server in watch mode. `npm test` checks typing physics, stationary and idle states, error locks and recovery, independent competition, difficulty targets, 3/4/8-player matching, CPU fill, disconnect substitution, the exact 10-second finish, persistent friendships, friend-request responses, presence, party invitations, invite expiry, host transfer, and shared friend races.
