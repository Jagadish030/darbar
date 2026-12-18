# Darbar — the royal card room

Premium card games in the browser, with online rooms for the family and bots for when nobody is around.
No build step, no server code and no accounts. It's plain HTML, CSS and JavaScript.

## Games (20)

| Game | Players | Notes |
|---|---|---|
| 13 Card Rummy | 2–6 | Pool (61 / 101 / 151 / 201 / 251 / 301), Points, Deals (2 / 3 / 6); wild joker, printed jokers, drop, wrong-show penalty |
| Poker | 2–8 | Texas Hold'em or Omaha, no-limit, side pots, blinds that double, rebuy |
| Teen Patti | 2–7 | Blind / seen, chaal, raise, show, side show; Classic, Muflis, AK47 |
| Court Piece (Rang) | 4 | Partners, trump called on 5 cards, Kot counts double |
| 29 | 4 | Partners, bidding 16–28, hidden trump, reveal, Pair rule |
| Bluff | 3–8 | Claim a rank, call "Bluff!" at any time |
| Gadha Chor | 2–8 | Pairs off; whoever holds the lone Queen picks up a letter of G-A-D-H-A |
| Satte pe Satta (Sevens) | 2–8 | Build out from the sevens |
| Bhabhi (Get Away) | 3–8 | Thulla rule; last one holding cards is the Bhabhi |
| Callbreak | 4 | Call 1–8 tricks, spades trump, must beat when you can; 3 / 5 / 10 rounds |
| Judgement (Kachuful) | 3–7 | Exact calls, shrinking hands, trump rotates ♠ ♦ ♣ ♥, dealer's hook |
| Hearts | 4 | Passing, shoot the moon |
| Spades | 4 | Partners, nil, bags |
| Gin Rummy | 2 | Knock / gin / undercut |
| Contract Bridge | 4 | Full auction with double / redouble, declarer plays dummy, duplicate scoring, Chicago vulnerability |
| Canasta | 2–4 | Partners at 4; wild 2s & jokers, red / black 3s, frozen pile, canastas, initial-meld minimums |
| Blackjack | 1–6 | Everyone vs the dealer; hit, stand, double, split |
| Klondike Solitaire | 1 | Draw 1 or 3, undo, hints, auto-finish |
| Spider Solitaire | 1 | 1, 2 or 4 suits, undo, hints |
| FreeCell | 1 | Four free cells, supermoves, safe auto-move home, undo, hints |

Every multiplayer game has bots at three skill levels (Easy, Medium, Hard). Bots only see what a real player in that seat would see.

## Features

- **TV + phones**: open Darbar on the TV (or a laptop on the TV), tap *Play on TV*, pick a game. The TV shows the table with a big room code and QR code; everyone scans it and plays from their own phone, which shows just their hand. The first person to join is the *captain* and can start games from their phone.
- **Rooms come back**: if the host's page reloads or the phone sleeps, Darbar offers to *Resume* the room with the same code and everyone reconnects. The screen is kept awake while a table is open.
- **Practice tools** (games with bots): *Coach* suggests your move, *Undo* takes it back, *Watch the hand again* replays the last hand, and every game has a step-by-step *Learn to play* tour.
- **Family scoreboard**: wins for every family member (not bots) across game nights, on the home screen.
- **Graphics**: Auto / Full 3D / Battery saver. Auto picks Battery saver on low-memory phones.

- **Online rooms**: the host taps *Online room*, shares the 5-letter code or the WhatsApp invite link, and adds bots to fill seats.
- **Bots cover for people**: if someone drops off mid-game, a bot plays their seat until they reconnect. Reconnecting is automatic.
- **Host settings**: decks, pool score, points / deals, stakes, blinds, turn timer (off / 15 / 30 / 60 s), and more per game.
- **Chat**: table talk with quick phrases (including *Shabash!* and *Chalo, jaldi!*).
- **Quick reactions**: floating emoji, speech-bubble phrases, and things to throw at each other (🍅 🥚 🌹 💐 💋 🧊).
- **Realism**: tilted 3D table with felt sheen, drawn King / Queen / Jack portraits, cards with thickness and light-aware shadows, clay chips, the dealer riffles and deals from their seat, a spotlight on whoever is playing.
- **Themes**: 6 tables (emerald felt, royal velvet, bordeaux, walnut, black marble, graphite), 4 card faces (classic, four-colour, noir & gold, modern), 6 card backs.
- **3D animation**: dealing arcs, card flips, lifts, chip stacks flying to the winner, confetti. Everything is GPU-composited, so it stays smooth on mid-range phones.
- **Sound**: synthesised in the browser (no audio files), plus vibration on Android.
- Rummy and Gin hands: drag cards to rearrange, group selected cards, *Auto* arrange, live meld labels.
- Stats and a record of wins on each device. Installs as an app (PWA), and solo games work offline after the first load.

## Put it online (free)

Online rooms need the site to be served over **https**, so everyone opens the same link. Any free static host works:

1. **Netlify Drop** (easiest): go to <https://app.netlify.com/drop> and drag the whole folder onto the page. You get a link like `https://something.netlify.app`.
2. **GitHub Pages**: push the folder to a GitHub repo, then go to *Settings → Pages* and deploy from the main branch.
3. **Vercel / Cloudflare Pages**: import the folder as a static site (no build command).

Open the link on your phone and tap *Add to Home Screen* to install it like an app. It also runs on a smart-TV browser.

To try it locally: run `node tools/serve.js` inside the folder and open `http://localhost:8093` (caching is off, so edits show up on reload).
Solo games also work if you just open `index.html`, but online rooms need http(s).

## How online play connects

By default, phones connect to each other directly (WebRTC peer-to-peer) through the free public PeerJS broker. The host's phone runs the game, so keep the host's screen on during play.

If a family member can't connect (some strict mobile or office networks block direct connections), edit `config.js` and add one of these free options:

- **A TURN relay**: Metered's *Open Relay* (free 20 GB a month) or Cloudflare TURN (free 1,000 GB a month). Paste the credentials into `turn: [...]`.
- **Supabase Realtime** (free tier): create a project, then paste its URL and anon key into `supabaseUrl` and `supabaseKey`. Game messages then go through Supabase instead of directly between phones.

Testing on one device: add `?net=local` to the URL to play between two tabs of the same browser (each tab acts as a different player, so you can test TV + phone mode with two tabs).

## Project layout

```
index.html          app shell
config.js           optional TURN / Supabase settings
css/                app, table themes, card faces & backs
js/core/            utilities, host (authoritative game loop), networking, audio, storage
js/games/           one file per game: rules engine + bot + table layout
js/ui/              card renderer & animation, app screens, chat & reactions
fonts/, icons/      self-hosted fonts and app icons
```

Each game file exports the same interface (`setup`, `act`, `view`, `turn`, `bot`, `ui.layout`), so adding a new game means adding one file.

## Coming later

Voice chat (WebRTC audio over the same rooms) is planned as the next step.
