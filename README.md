# Editor Dungeon

A text-based **shop-management sim** that runs **inside your editor document**.

No webview, no sidebar, no terminal. The game panel is plain text inserted into the file you are
already editing, and it is redrawn every time you type. You play by typing commands into the
document the way you would type code — the extension reads the characters back and answers them.

You run the Ember Outpost, a supply stall at the bottom of a dungeon stair. Adventurers come down for
potions, torches and rations; you buy wholesale, set the tags, open the counter, and try to bank
enough gold to buy the deed before the rent eats you.

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 Ember Outpost                                 Day 3  2/8
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 Gold 268   Goal 1500   Rep [██████░░░░░░] 44
 Rent 22/day   Upkeep 0   Shelf 8/good
 Stock Potion 5  Torch 8  Ration 3
 Price Potion 24  Torch 10  Ration 7
 Today 6 sold   86 in   34 out

 ◇ News: a caravan camps at the stair, wholesale goods are 20% cheaper.
   Upgrades  Shelves

  · 4 adventurers look over the counter.
  · Sold 2 Healing Potion, 1 Torch Bundle for 58 gold.

 open  buy <good> <n>  price <good> <n>  upgrade  close
> buy potion 4
```

## How it works

The extension never intercepts your keystrokes. It lets the character land in the document first,
then takes over the document around it:

1. you type a character — VS Code inserts it normally;
2. `onDidChangeTextDocument` fires and `GamePanel.classifyChange()` decides whether that change is
   player input (a single character, `Enter` or `Backspace` inside the panel area) or you writing code;
3. `editor.edit()` replaces the whole previously inserted panel block with the next frame, which also
   removes the character you just typed;
4. those self-inflicted edits run under an `internalEdit` flag so they never feed back into step 2;
5. the panel is detached before saving and re-inserted afterwards, so the game never ends up in your file.

The `> input` line is always the last line of the block, and the caret is parked at the end of the
block, which is exactly why your typing continues the command line.

This approach is borrowed from [qwerty-learner-vscode](https://github.com/uuvccc/qwerty-learner-vscode),
which does the same thing to practice typing inside the editor.

## Getting started

```bash
git clone https://github.com/uuvccc/editor-dungeon.git
cd editor-dungeon
npm install
npm run compile
```

Then open the folder in VS Code and press `F5` to launch an Extension Development Host.
Inside that window, open any text file and press `Ctrl+Alt+G` (`Cmd+Alt+G` on macOS).

If you would rather build a package:

```bash
npx vsce package
code --install-extension editor-dungeon-0.1.1.vsix
```

## Playing

| Action | How |
| --- | --- |
| Start / stop (one key, both ways) | `Ctrl+Alt+G` (`Cmd+Alt+G` on macOS), or the command palette |
| Submit a command | type it after `> ` and press `Enter` |
| Fix a typo | `Backspace` |
| Hide / show the panel | `Esc` while the shop is running |
| Restart the run | command palette → `Ember Outpost: Restart` |
| Check for a new version | command palette → `Ember Outpost: Check for Updates` |

| Command | Meaning |
| --- | --- |
| `open` (`serve`, `trade`) | trade one slot of the day: adventurers walk in and buy |
| `buy <good> <qty>` (`stock`) | restock from the caravan at today's wholesale price |
| `price <good> <gold>` (`tag`) | retag a good, free of charge |
| `upgrade` / `upgrade <name>` | list or install an upgrade |
| `close` (`打烊`) | end the day early and settle the books |
| `look` (`l`) | describe the shop and today's news |
| `status` (`st`) | show the day, gold, reputation, stock and tags |
| `help` (`h`) | list every command |
| `restart` (`new`) | start a new run |

Goods are `potion`, `torch` and `ration`; the Chinese aliases `药水` / `火把` / `干粮` work too.

### How a day works

- A day has **8 slots**. `open`, `buy` and `upgrade` each spend one; `price`, `look`, `status`,
  `help` and `restart` are free.
- Every customer decides on their own: if the shelf is empty they leave angry, if your tag is above
  what they are willing to pay they walk out, and reputation drops for both. Selling at or below the
  fair price keeps the queue happy and reputation climbs.
- Reputation brings more customers per opening, and more reputation means adventurers accept a
  higher tag before they balk.
- At the end of the day rent (which grows as the shop gets busier) and clerk upkeep are charged.
  A shop that cannot pay them is boarded up — that is the losing ending.
- Random overnight events — a cheap caravan, a storm, a rumour from the crypt, thieves, a bard,
  a rival stall — change tomorrow's prices and crowd.
- Bank **1500 gold** and you buy the deed to the stair: that is the winning ending.

### Settings

| Setting | Default | Description |
| --- | --- | --- |
| `editor-dungeon.showHints` | `true` | Show the command hints at the bottom of the panel |
| `editor-dungeon.removeOnSave` | `true` | Remove the panel before saving and restore it afterwards |
| `editor-dungeon.update.checkOnStartup` | `true` | Check GitHub for a new version once a day when VS Code starts |
| `editor-dungeon.update.mirrors` | `gh-proxy.com`, `ghfast.top`, `ghproxy.net` | Proxy prefixes tried in order when a direct connection to GitHub fails |

## Updates

The extension updates itself from its own GitHub releases:

- at startup it asks for the latest release in the background, at most once a day;
- if a newer version exists you get a notification — nothing is installed without a click;
- the VSIX is downloaded into the extension's global storage, installed through
  `workbench.extensions.installExtension`, and then VS Code offers to reload the window;
- every request (release metadata and the VSIX itself) tries a direct connection first and falls
  back to the mirror prefixes in `editor-dungeon.update.mirrors`, so a blocked GitHub does not
  break the update;
- `Ember Outpost: Check for Updates` in the command palette runs the check on demand;
- while running in the Extension Development Host the updater stays idle, so `F5` never replaces
  the code you are debugging.

## Things worth knowing

- While a game is running the document is modified, so it will show as unsaved. Saving strips the
  panel out, and it is put straight back after the save finishes.
- Typing anywhere outside the panel area is left alone — you can keep editing your code above or
  below the panel, and the panel moves with it.
- Keep the caret at the end of the panel input line while playing. Clicking elsewhere is safe, but
  your keystrokes go wherever the caret is.
- Suggestion widgets (IntelliSense) can steal `Enter` in some languages, so plain text or a scratch
  file gives the smoothest experience.

## Project layout

```
src/
  index.ts              extension entry: commands, context key, event wiring, input buffer
  editor/GamePanel.ts   document insertion/replacement engine (the delicate part)
  game/Outpost.ts       shop logic: customers, pricing, upgrades, day settlement (pure TypeScript)
  game/world.ts         goods, upgrades, events, goal and rent numbers
  game/render.ts        renders a ShopState into the panel text
  game/types.ts         state and data types
  game/smoke.ts         logic smoke test, run through npm run smoke
  update/updater.ts     release check and self-update, with proxy mirrors as fallback
```

## Development

```bash
npm run check    # tsc --noEmit (strict)
npm run smoke    # compile to out/ and trade a whole run through every assertion
npm run compile  # webpack bundle to dist/index.js
npm run watch    # incremental bundle while developing
```

`AGENTS.md` documents the invariants of the panel engine and the conventions to follow when changing
it; read it before touching `src/editor/GamePanel.ts`.

## Acknowledgements

- The document-as-canvas technique comes from [qwerty-learner-vscode](https://github.com/uuvccc/qwerty-learner-vscode).
- Built with nothing but the VS Code API, TypeScript and webpack.

## License

MIT
