# NomNom Verse

![The title screen: the NomNom Verse logo lands on the band hit of the main theme](screenshots/title-opening.jpg)

A digital version of the **NomNom Verse** trading card RPG (Kickstarter Base Set, 167 cards, rulebook v1.1): a
roguelike PvP dungeon crawler that uses cards for the RNG. Lead a Party of Champions down the Dungeon, battle the
other explorer's Nomsters, gain XP, level up, gear up, and KO their Boss, or their whole Party, before they KO yours.
Played with the keyboard or a controller.

## Download

The newest build is under **Releases** on this page:

- **Windows:** `NomNom-Verse-Setup-….exe`
- **Ubuntu:** `NomNom-Verse-Ubuntu-….deb`

This is an early build. An installed app looks here for a newer one and updates itself; if an update ever fails,
uninstall the app and install the newest one fresh.

## What's in it

![The title screen's menu: decks, the AI's level, the rules stage](screenshots/title-menu.jpg)

- **The whole Base Set.** All 167 cards, every printed line of their text, played by the rulebook and the designer's
  rulings. The rules are checked page by page against the rulebook.
- **Play the AI** at three levels:
  - **Easy** plays like a new player, one informed move at a time.
  - **Normal** knows its whole deck and pushes for the Boss once its Party is levelled and equipped.
  - **Hard** plans several moves ahead.
- **Learn it in stages.** Six lessons, and matches at three rules stages: Basics (no Sector effects, no Genetics),
  Sectors, and the full game.
- **Two players.** Hot-seat on one computer, or online: host a game from the app and share the address.
- **Decks.** Browse and search all 167 cards, build your own deck with the deck rules checked as you go, and share it as
  a short code. Every starter deck is included.
- **Replays.** Watch a finished match again on a dungeon map with animated pixel characters, and save it as a video.
- **The Sandbox.** Put any card anywhere, set the dice, play legal actions and read what each one did; save a bug report
  with a ready-made test.
- **The Lore codex.** The heroes, Nomsters and places of the NomNom Verse.
- **Music.** The real NomNom main theme by **Can1Live** opens the title screen. Every Sector has its own chiptune song,
  and the title screen's follow-up song, "Are You Ready?", plays after the main theme.

![A match: both Parties in the Dungeon, the Sectors down the middle, your hand on the left, the card you are reading on the right](screenshots/play.jpg)

## Controls

Every control can be changed under **Controls** on the title screen or **Menu** in a match.

| Action | Keyboard | Controller |
|---|---|---|
| Move the cursor / step a moving card | Arrows or WASD | D-pad |
| Choose | Enter or Space | A |
| Back / cancel | Esc or Backspace | B |
| Move the selected card | M | X |
| Attack with it | F | Y |
| Its activated abilities | 1 to 4 | |
| Next / previous card that can act | E / Q | RB / LB |
| Zoom in / out / the whole board | + / - / 0 | RT / LT / Back |
| Read the card under the cursor | R | Right stick click |
| Jump to your hand, your field, the Sectors, their field | T | Left stick click |
| End the phase | P | Start |

<p>
  <img src="screenshots/decks.jpg" alt="The deck builder: search the cards, build a deck, share it as a code" width="49%">
  <img src="screenshots/lore.jpg" alt="The Lore codex" width="49%">
</p>

![The Sandbox: place any card anywhere and play it by the rules](screenshots/sandbox.jpg)

## Build it

```
npm ci
npm run dev            # the game at http://localhost:8080
npm run check          # typecheck and build
npm run desktop:pack   # the desktop app for this machine, unpacked
npm run installers     # the installers into release/ (the Windows one on a Windows PC: --win for it alone)
npm run online:build && npm run online   # the online server
```

This repository holds the released game only, one commit per release. Development happens elsewhere.

## Credits

**NomNom Verse** is a trading card RPG by **Senpai Studio**, created by Victor Larson. The cards and their art, names
and text are © Senpai Studio 2024. Official site: [worldofnomnom.com](https://worldofnomnom.com). Community news, rules
and decklists: [The NomNomicon](https://thenomnomicon.com).

Main theme, "NomNom Verse", by **Can1Live**. The card artists are credited in the game, under **Credits**.

This digital table is an unofficial fan project.

Last release: 2026-12-12.
