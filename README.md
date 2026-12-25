# Editor Dungeon

A turn-based text-adventure RPG that runs **inside your editor document**.

No webview, no sidebar, no terminal. The game panel is plain text inserted into the file you are
already editing, and it is redrawn every time you type. You play by typing commands into the
document the way you would type code — the extension reads the characters back and answers them.

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 Ember Dungeon                                     Turn 3
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 HP   [████████████] 72/72  ATK 14  DEF 3  GOLD 0
 Bag  Healing Potion x1  Iron Key  Steel Longsword

 ◇ Echo Corridor
   Moss covers the stone and your steps bounce back at you.
   The guardroom is north, a ruined cellar lies east.
   Exits  north(n)  south(s)  east(e)

 ⚔ Skeleton Guard [████░░] 12/18

  · You enter the Echo Corridor.
  · You hit the Skeleton Guard for 14 damage.
  · The Skeleton Guard hits you for 2 damage.

 go <n|s|e|w>  look  attack  flee  use  status  restart
> attack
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
Inside that window, open any text file and press `Shift+Alt+G` (`Ctrl+Shift+G` on macOS).

If you would rather build a package:

```bash
npx vsce package
code --install-extension editor-dungeon-0.1.0.vsix
```

## Playing

| Action | How |
| --- | --- |
| Start / stop | `Shift+Alt+G` (`Ctrl+Shift+G` on macOS), or the command palette |
| Submit a command | type it after `> ` and press `Enter` |
| Fix a typo | `Backspace` |
| Hide / show the panel | `Esc` while the game is running |
| Restart the run | command palette → `Ember Dungeon: Restart` |

| Command | Meaning |
| --- | --- |
| `go <n\|s\|e\|w>` or just `n` / `s` / `e` / `w` | move to the next room |
| `attack` (`a`) | hit the monster in front of you |
| `flee` (`f`) | try to break away — 40% chance |
| `use` (`u`) | drink a healing potion |
| `look` (`l`) | describe the current room again |
| `status` (`st`) | show HP, ATK, DEF and gold |
| `help` (`h`) | list every command |
| `restart` (`new`) | start a new run |

The goal is the throne hall at the bottom of the dungeon. Seven rooms, three fights, one locked door
and one longsword stand between you and the abyss knight.

### Settings

| Setting | Default | Description |
| --- | --- | --- |
| `editor-dungeon.showHints` | `true` | Show the command hints at the bottom of the panel |
| `editor-dungeon.removeOnSave` | `true` | Remove the panel before saving and restore it afterwards |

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
  game/Dungeon.ts       dungeon and combat logic, pure TypeScript with no vscode dependency
  game/world.ts         room data and direction aliases
  game/render.ts        renders a GameState into the panel text
  game/types.ts         state and data types
  game/smoke.ts         logic smoke test, run through npm run smoke
```

## Development

```bash
npm run check    # tsc --noEmit (strict)
npm run smoke    # compile to out/ and play one full run through every assertion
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
