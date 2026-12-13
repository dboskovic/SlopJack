# SlopJack

**Blackjack practice at a 3D casino table.** Play offline with practice chips, get feedback on each decision, and replay the same cards to try a different move.

[**Watch the 48-second trailer**](https://github.com/dboskovic/SlopJack/raw/refs/heads/main/media/SlopJack-Trailer.mp4) · [Mac](https://github.com/dboskovic/SlopJack/releases/latest/download/SlopJack-macOS.zip) · [Windows](https://github.com/dboskovic/SlopJack/releases/latest/download/SlopJack-Windows-x64.zip) · [Browser](https://github.com/dboskovic/SlopJack/releases/latest/download/SlopJack.html)

[![The seated view in SlopJack. A pair of eights faces a dealer six, with the strategy guide on the left and your chips in front of you.](media/table.jpg)](https://github.com/dboskovic/SlopJack/raw/refs/heads/main/media/SlopJack-Trailer.mp4)

## Pick your table

| Download | Getting started |
| --- | --- |
| [Mac](https://github.com/dboskovic/SlopJack/releases/latest/download/SlopJack-macOS.zip) · macOS 14+, Intel or Apple silicon | Unzip and open **SlopJack.app**. |
| [Windows](https://github.com/dboskovic/SlopJack/releases/latest/download/SlopJack-Windows-x64.zip) · x64 | Extract the whole ZIP and run **SlopJack.exe**. Requires Microsoft Edge WebView2 Runtime. |
| [Browser](https://github.com/dboskovic/SlopJack/releases/latest/download/SlopJack.html) · no install | Save **SlopJack.html** and open it in a desktop browser. |

The desktop builds may trigger a security warning. The Mac app is ad hoc signed without Apple notarization. The Windows app is unsigned.

## Play your first hand

1. Choose **Deal first hand**. If the bank opens, choose **Buy chips & deal**. The bank uses unlimited practice credit. No real money is involved.
2. Make your call. Press **H** to hit, **S** to stand, **D** to double, or **P** to split. Press **Space** or **Enter** for the next round.
3. Click a stack to bet a chip. Click an editable chip on the felt to take it back. Changes during a hand apply to the next round.

SlopJack saves as you play. Reopen the same app to continue. For the browser version, keep the file in the same location and use the same browser profile.

## Was it a good call?

You split two eights against a six and lose both hands. Did you make a mistake? **Click a bar above the table** to see the cards and actions. The bars show money won or lost over your last 200 hands. The dots grade your decisions separately.

- **Compare moves.** The strategy guide shows win, push and loss chances, expected value (EV), and what that means in dollars for your bet. Compare the unseen cards in the shoe with an estimate based on the Hi-Lo count.
- **Catch a misclick.** Turn on Dealer Coach to confirm costly moves before they happen. Pick another action right away, press **Esc** to cancel, or **Enter** to commit.
- **Try it again.** Open **☰ → Shoe history** to replay a shoe in the same order with a separate practice bankroll. Exit replay to return to your live game.

Open **☰** in the upper right to change table rules, hide the count, switch cameras, or run a simulation.

[Player and developer guide](docs/guide.md) · [All releases](https://github.com/dboskovic/SlopJack/releases) · [Checksums](https://github.com/dboskovic/SlopJack/releases/latest/download/SHA256SUMS) · [Build status](https://github.com/dboskovic/SlopJack/actions/workflows/build.yml)
