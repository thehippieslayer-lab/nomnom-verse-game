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
  a short code. Every starter deck is included. A deck coach reads the deck you are building and says what it is short
  of.
- **Replays.** Watch a finished match again on a dungeon map with animated pixel characters, and save it as a video.
- **The Table Companion.** Playing with the paper cards? Set the board up as it stands on your table (any card
  anywhere, damage, levels, the dice) and ask what to play: the AI answers for whoever decides now, with its reasons.
  Ask what a move would do before you make it: the rules answer plays it out on a copy and shows the card lines, rule
  terms and rulebook pages behind the result.
- **A match is kept.** Close the game or reload the page in the middle of a match and it is there when you come back.
- **The Lore codex.** The heroes, Nomsters and places of the NomNom Verse.
- **Music.** The real NomNom main theme by **Can1Live** opens the title screen. Every Sector has its own chiptune song,
  and the title screen's follow-up song, "Are You Ready?", plays after the main theme.
- **The board in one row.** The ten Sectors run across the middle, and each Party walks its own path along the top or
  the bottom, its cards beside it. Every card in play shows its name, numbers and state at the whole-board zoom; zoom
  in to half the board or one path for a closer look. Hover over a card for its text (the INFO switch turns that off).
  Each Boss stands on its own stand at its end of the board. A card shows what holds it (a raised shield, silenced
  Items, a Sector's rule), and a mark appears on it when one of its printed lines fires.

![A match: the ten Sectors in a row across the middle, each Party on its own path with its cards beside it, a Boss on its stand at each end, your hand along the bottom, the menu at the bottom right](screenshots/play.jpg)

## Controls

Every control can be changed under **Controls** on the title screen or **Menu** in a match.

| Action | Keyboard | Controller |
|---|---|---|
| Move the cursor | Arrows or WASD | D-pad |
| Step a moving card along its path | Left / Right (or A / D) | D-pad left / right |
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
| All your cards at once | Tab | |

<p>
  <img src="screenshots/decks.jpg" alt="The deck builder: search the cards, build a deck, share it as a code" width="49%">
  <img src="screenshots/lore.jpg" alt="The Lore codex" width="49%">
</p>

![The Table Companion: set up a board from a paper game, ask what to play and what a move would do](screenshots/companion.jpg)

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

### The game

**NomNom Verse** is a trading card RPG by **Senpai Studio**. The cards and their art, names and text are © Senpai
Studio 2024. Official site: [worldofnomnom.com](https://worldofnomnom.com).

**The NomNom team**, as the NomNomicon's news posts name them:

- **Victor Larson** (@SenpaiSlik): creator, art director and world builder; co-founder of NomNom Verse
- **Tessa Jones** (@tyranitessa): the official Art Team
- **Donovan Diaz**: the official Art Team, from concept work to the Sector illustrations
- **Johnny** (@moldypotions): R&D specialist and writer
- **Benjamin** (@Senpai | Benjamin): team member
- **Donny** (@grimbytez): finances and Sector artwork
- **Brian**: production manager
- **Hunter George** (Can1Live): the official theme song
- **Bryce Pepenbrook**: voice actor

With thanks from the rulebook to **the NomNom Verse Research Squad**, and to the Kickstarter's **guest artists**:
Emily Nancy, PONCHO, Isaac Sky Lee, Sebastian Botello, Kris Kampmann, Wafalo, AJUCHOA and Levitzo.

**[The NomNomicon](https://thenomnomicon.com)**, created and maintained by **CutThroat**: the community's home for NomNom
news, rules, decklists, lore and the artist gallery, and the source of much of what this table knows.

### Card artists

From the credit printed on each of the 167 cards (a card two artists share counts for both):

| Artist | Cards | Artist | Cards |
|---|---|---|---|
| Victor Larson | 79 | Wafalo | 2 |
| Tessa Jones | 45 | A. Boersma | 1 |
| Donovan Diaz | 33 | A. Colby | 1 |
| Emily Nancy | 19 | Ayveator | 1 |
| Kyle Culp | 4 | C. Rentko | 1 |
| AJ Uchoa | 2 | Grendel | 1 |
| Isaac Sky Lee | 2 | J. Abel | 1 |
| K. Campos | 2 | M. Venus | 1 |
| Kris Kampmann | 2 | N. Gamsby | 1 |
| Levitzo | 2 | N. Nuzzo | 1 |
| PONCHO | 2 | P. Walker | 1 |
| Sebastian Botello | 2 | | |

**Full art:** the textless full art of 41 cards comes from
[the NomNomicon's Full Art Alley](https://thenomnomicon.com/artist-gallery/), by Victor Larson, Emily Nancy, Tessa
Jones and Kevin Campos, as the gallery credits it.

**Lore:** the Lore codex is the lore the NomNom team shared on Discord and social media, as collected by
[the NomNomicon](https://thenomnomicon.com/category/lore/), with art by the artists credited there, among them
@SenpaiSlik and @tyranitessa.

### Music

Main theme, the NomNom official theme song, by **Can1Live** (Hunter George). The Sector songs and "Are You Ready?" are
made for this table.

### Fonts

Press Start 2P (CodeMan38) and VT323 (Peter Hull), both under the SIL Open Font License.

This digital table is an unofficial fan project.

Last release: 2027-01-01.
