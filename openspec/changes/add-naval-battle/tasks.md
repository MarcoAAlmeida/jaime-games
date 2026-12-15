## 1. Safety net and shared parts

- [ ] 1.1 Bring the Tic-Tac-Toe browser checks into the repo (Playwright, `npm run test:e2e`, local or live)
- [ ] 1.2 Move seats, avatars, saving and expiry into `MatchRoom`; move the players panel into a component
- [ ] 1.3 The Tic-Tac-Toe checks still pass, and a match saved before the change still opens

## 2. Rules

- [ ] 2.1 `shared/naval-battle.ts`: fleet check, random layout, shots, sinking, rounds, score
- [ ] 2.2 `viewFor`: what a player or a watcher may see
- [ ] 2.3 Tests for the rules, and for views never holding hidden ships

## 3. Room

- [ ] 3.1 `NavalBattleRoom`: ready, fire, again; a separate view for each person

## 4. Art and sound

- [ ] 4.1 Put the four ships together from the Sea Warfare Set; record the files and licence in `docs/assets.md`
- [ ] 4.2 Choose the sounds, including a CC0 splash; player with mute

## 5. Pages

- [ ] 5.1 Setup: shuffle, drag, turn, Ready
- [ ] 5.2 Battle: aim and Fire, both seas, hits, misses, sunk ships, result, play again
- [ ] 5.3 Start page and landing page card

## 6. Verification

- [ ] 6.1 Browser checks: full round, secrecy of everything received, refused shots and fleets, watcher, reconnecting, mute
- [ ] 6.2 Setup and battle fit 660 x 330 and 568 x 250; squares are at least 36 px wide at 660 x 330
- [ ] 6.3 Deploy, then repeat the checks live, with Tic-Tac-Toe's
- [ ] 6.4 Marco: desktop and phone
- [ ] 6.5 Update `docs/roadmap.md`
