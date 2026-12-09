# NomNom Verse

A digital version of the NomNom Verse card game (Kickstarter Base Set, 167 cards, rulebook v1.1): a roguelike PvP
dungeon crawler that uses cards for the RNG, played with the keyboard or a controller.

**Download:** the newest build is under **Releases** on this page: the Windows installer (`NomNom-Verse-Setup-….exe`)
and the Ubuntu package (`NomNom-Verse-Ubuntu-….deb`). This is an early build: an installed app looks here for a newer
one, and if an update ever fails, uninstall it and install the newest one fresh.

## Build it

```
npm ci
npm run dev            # the game at http://localhost:8080
npm run check          # typecheck and build
npm run desktop:pack   # the desktop app for this machine, unpacked
npm run installers     # the Windows installer and the Ubuntu package, into release/
npm run online:build && npm run online   # the online server
```

This repository holds the released game only, one commit per release. Development happens elsewhere.

Last release: 2026-12-09.
