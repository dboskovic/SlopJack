# SlopJack player and developer guide

[Downloads and quick start](../README.md) · [Latest release](https://github.com/dboskovic/SlopJack/releases/latest) · [Build status](https://github.com/dboskovic/SlopJack/actions/workflows/build.yml)

Each push to `main` starts all three builds. The download links update together when all three pass their checks.

[Play](#play) · [Chips](#casino-bank-and-chips) · [Hand history](#reviewing-hands) · [Dealer Coach](#dealer-coach) · [Building from source](#building-desktop-releases)

## Desktop

Drag the empty top strip to either side of the chart to move the window. The table uses WebGL 2 in the system webview. Simulation and strategy work use local workers. SQLite runs in the Rust app, with no network server. History → Download SQLite opens a native save dialog.

The desktop app starts with its own game, independent of the browser and Python versions. Its database is `~/Library/Application Support/com.felt.blackjackpractice/practice.sqlite` on macOS or `%APPDATA%\com.felt.blackjackpractice\practice.sqlite` on Windows. The desktop and Python versions use the same database schema. No player data is included in the release archives.

### Building desktop releases

Use Node 22, `npm ci`, stable Rust with Cargo and the native Tauri build prerequisites for the target OS. Run `npm run desktop` for development. `npm run desktop:assets` stages the UI in `dist/ui`. For native storage tests, run `cargo test --manifest-path src-tauri/Cargo.toml` after staging the UI.

- On macOS, install both targets with `rustup target add aarch64-apple-darwin x86_64-apple-darwin`. Run `npm run desktop:mac`, then `python3 desktop/package.py mac` to copy and ad hoc sign the local app and create the ZIP.
- On x64 Windows with MSVC, run `npm run desktop:windows -- --target x86_64-pc-windows-msvc`, then `python desktop/package.py windows x86_64-pc-windows-msvc`.
- Cross-building on macOS uses `rustup target add x86_64-pc-windows-gnullvm` and LLVM-MinGW on PATH. Set `CARGO_TARGET_X86_64_PC_WINDOWS_GNULLVM_LINKER` and `CC_x86_64_pc_windows_gnullvm` to `x86_64-w64-mingw32-clang` and `AR_x86_64_pc_windows_gnullvm` to `x86_64-w64-mingw32-ar`. Run `npm run desktop:windows -- --target x86_64-pc-windows-gnullvm`, then `python3 desktop/package.py windows`.

## Browser

Download SlopJack.html and open it in a current desktop browser. No install or network needed. Use a regular window and the same browser profile and file location for each session. Browser storage contains a SQLite snapshot. Use History → Download SQLite for a permanent copy before clearing site data. Use one tab at a time.

For a separate, file-backed database, double-click Play.command on macOS or run python3 server.py 8765 --open with Python 3.11 or newer. Leave that terminal running while you play. This version writes practice.sqlite beside server.py. The builds have independent histories.

## Play

Choose **☰ → Camera** to switch between Seated (the default), Overhead and Classic. Both 3D views use WebGL 2. Cards slide through the right shoe and turn over on the way to the hand. Starting the next round sweeps the previous hand into the left discard tray. The model uses 63 × 89 mm cards with 0.30 mm stock throughout. If the browser cannot create a WebGL context, play continues on the classic table. The camera selection is saved with your preferences. Switching views preserves the current hand and wagers. The 3D table uses locally generated artwork, a perspective camera, shadow maps and a separate mesh instance for each shoe card and chip. The background is a soft-focus illustration.

Open ☰ in the upper right for Simulator, History, table rules, sound and play settings. Before the first deal, choose 1–8 decks and 1–3 hands. The performance chart floats at the top, the count sits below the shoe, and your chips sit behind the curved betting line. Click the strategy guide title to expand or collapse it. Open Review in the last-move panel to inspect a settled round.

### Shuffling and replay

The table and simulator use Fisher–Yates with Web Crypto random numbers and rejection sampling. Each shoe has a fixed card order once shuffled. In ☰ → Rules, set the target penetration and choose a fixed cut or a random offset of up to five percentage points in either direction. The default is 75% with variation. The game rounds the cut to whole cards and reserves at least 8 cards plus 4 per seat. It finishes the round that reaches the cut before shuffling. If a round consumes the last card, the game recycles only prior rounds’ discards in an independently shuffled order and starts a new shoe next round. EV estimates may be unavailable when there are too few cards to finish a trial.

Burn first card is off by default. Face down removes one card from play without counting it. Both EV models and the true count include that card among the unseen cards. Real speed lengthens the shuffle. Sound and reduced motion apply to the shuffle as well.

Open ☰ → Shoe history to see the percentage dealt (excluding the burn), cut position, settled rounds, peak true count and net profit. Hiding the count also hides the peak. The last 20 shoes are saved when the cut round settles or you end a session after playing. Shoes already in progress before this update keep their order and begin tracking at the next shuffle.

Replay starts with a copy of the original rules, wagers, chips, burn, cut and card order. Different moves can change which hand gets the next card. You can play through the cut, even if you ended the original session early. Replay uses its own temporary bankroll, chart and results. Exit replay or reload to resume the live table.

### Playing a hand

| Action | Shortcut |
| --- | --- |
| Deal or advance | Enter or Space |
| Hit | H |
| Stand | S |
| Double | D |
| Split | P |

Each starting hand can split three times for up to four hands. Split aces receive one more card each. If every hand busts, the round ends immediately. Otherwise, the dealer starts a separate pile to the left of the original two cards. Each new draw lands on top and slightly to the right of the previous draw.

Your game saves after each deal and decision. Reopening restores your cards, shoe, active hand, wagers and session stats. Completed rounds resume without paying out again. Opening Simulator or History preserves the current table. New session clears the saved table and keeps your casino account.

### Table settings

- **Real speed** adds time between cards and a pause when the dealer reveals the hole card. Controls unlock when the deal ends. Reduced motion follows your system preference and keeps the pacing.
- **Sound** controls the offline card, chip and result effects. A glass smash plays on a bust. A stretching sound starts on the dealer’s third extra draw and continues until the last card lands.
- **Show hand totals** hides or reveals both player and dealer totals. **Show count** controls running and true counts independently, including in History.
- **Strategy guide** marks a decision as guided if you open it during that decision. Even with the guide closed, Review highlights the best moves.

### Reading your feedback

Your chosen button flashes green for basic strategy, purple with sparkles when Hi-Lo identifies a clear improvement over basic strategy, or red when neither recommends your choice.

The basic strategy chart uses multi-deck strategy across all deck counts. Rule changes apply at a new session. Load table rules in Simulator to copy saved overrides. Simulations use flat one-unit wagers on each initial hand. Simulation wins count positive net results per starting hand, combining splits. Practice history counts each settled split separately.

The exact-shoe odds sample 15,000 outcomes per legal move from the unseen shoe after a dealer peek. They model the selected hand in isolation with subsequent moves following the configured policy. EV is net units per original unit wagered. Small EV differences can be noise. These are practice estimates.

The additional Hi-Lo EV panel samples 30,000 outcomes per move using only the running count, unseen card count and currently visible cards. It conditions a finite-deck high/neutral/low distribution on `high − low = running count`, then averages over compatible unseen ranks. It does not inspect actual hidden ranks or shoe order. Each move uses paired, deterministic trial streams; future moves follow basic strategy. A non-book move must improve EV by more than 2.58 paired standard errors (and 0.002 units) before becoming the Hi-Lo recommendation. Near ties favor the book. These are count-based estimates, not perfect-information or globally optimal strategies. The standard Hi-Lo tags and true-count method are described in [Wizard of Odds’ Hi-Lo guide](https://wizardofodds.com/games/blackjack/card-counting/high-low/).

Each decision saves its pre-action EV comparison and grading. New `decisions.odds` JSON contains `rows`, `hiLo`, `grade` and `moves`; older array-only records remain readable.

## Casino bank and chips

Click My chip stack to open the casino bank. Choose a denomination when buying chips; purchases use your account balance first, then the unlimited practice credit line. Existing chips keep their colors. Each physical stack holds up to 20 chips; overflow fills rows of one, two, three and more stacks behind the front stack. Rack, editable-bet and live-wager chips all use the same per-chip height, including partial stacks. Cash out available chips into your account and use Repay credit to pay down the line.

Click a rack stack to place one chip at the player’s existing wager position beneath the cards. There is no separate chip drop zone. Tab selects more chips and Shift-Tab fewer while the stack is selected; click again or press Enter to apply the selected quantity. You can also hold the pointer down, change the quantity with Tab/Shift-Tab, and release to move that batch. Escape leaves selection so Tab resumes moving focus normally. Click table chips to return them to your rack.

Drag a rack stack onto a different denomination to color chips up or down. Coloring up exchanges as many complete groups as possible and leaves the excess chips in their original color: six $25 chips become one $100 chip with two $25 chips left behind. Coloring down still makes an exact exchange, such as one $100 chip becoming four $25 chips. Use Show small change to reveal empty fractional denomination stacks as exchange targets. No automatic color changes are made. Winnings match the wager’s chip colors, with smaller chips for fractional payouts. Returned wagers keep their original chips.

The editable bet is per starting hand. The default limits are $25–$1,000, adjustable in Rules. With multiple starting hands, dealing takes enough existing chips to match the bet for each hand. Doubles and splits need a matching additional stake. If you need change, exchange chips in your rack first. Live wagers are locked; chip edits during a hand build the next round’s bet beside the original wager, on its right. Repeat or dealing with an empty bet repeats the previous stake using existing chips. Your inventory, editable bet and live wagers are saved for restart.

History keeps strategy results in units and shows dollar results for rounds with casino wagers. Simulator uses practice units independently of the account.

## Reviewing hands

The compact top chart follows the last 200 settled hands across sessions and restarts, counting split hands separately. Green profit bars rise above zero and red loss bars fall below it. Click any bar to open its cards, dealer cards and action sequence; Escape or clicking outside closes the popover. Focus the chart and use Left/Right or Home/End to inspect hands, then Enter or Space to open their details.

The dots below each bar track decision quality independently of money: gold for book play, purple when every deviation follows Hi-Lo, red for a mistake, and gray when no decision was needed. New rounds save each split hand’s decision path in `rules.handDecisions`; older history groups decisions by starting seat. Older rounds without a recorded dollar wager remain in the window with an unknown-dollar marker rather than an invented dollar result.

## Dealer Coach

Turn on Dealer Coach beside the strategy guide to catch costly accidental moves before they execute. The saved default threshold is 30%; it is configurable from 0% to 1,000%. The threshold measures the EV gap as a percentage of the original stake: 30% means a loss of more than 0.30 expected units per original unit bet. This definition works for positive, zero and negative EV recommendations. It uses the Hi-Lo recommendation and estimates when available, otherwise the active strategy recommendation and exact-shoe estimates. Missing estimates never create a warning.

The confirmation shows the chosen move, recommendation and EV difference. Enter or Space continues with the original choice, H/S/D/P or an alternative button immediately executes that legal move, and Escape or Cancel closes the warning with the hand and wagers untouched. A choice made after seeing the coach is recorded as guided. Unanswered confirmations are discarded on restart, leaving the saved hand unplayed. Dealer Coach starts off and its switch and threshold persist across restarts.

## Analysis

A browser recovery copy also preserves the latest move if you close before a database write finishes. Continue using the same browser profile and file location (or server address) to resume.

Both SQLite formats expose rounds, hands, decisions and simulations. Timestamps are UTC. Card IDs are zero-based, rank = id % 13 + 1 with ace low, suit = floor(id / 13) in spade, heart, diamond, club order. Dealer ace is 11 in decisions.up.

```sql
SELECT situation, up, COUNT(*) AS decisions,
       ROUND(100.0 * AVG(action = book),1) AS book_accuracy
FROM decisions WHERE guided = 0
GROUP BY situation, up ORDER BY decisions DESC;
```

All playable builds include Three.js locally. The license is in THREE-LICENSE.txt. After editing src/table.js, src/stock.mjs or src/art.js, run `npm ci` once and `npm run build` to bundle table3d.js and regenerate SlopJack.html. For changes outside the 3D renderer, `python3 build.py` reuses the checked-in bundle. Run `npm test` for the game and server checks.
