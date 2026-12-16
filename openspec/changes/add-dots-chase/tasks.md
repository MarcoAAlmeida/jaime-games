## Step 1: does the movement feel good?

### 1. Rules and map

- [x] 1.1 `shared/dots-chase.ts`: run, jump, land and wrap, at fixed steps, without net, stamina or exit
- [x] 1.2 The map, four screens wide
- [x] 1.3 Tests: same inputs give the same result, landing, gaps, the seam

### 2. Room

- [x] 2.1 `MatchRoom` lets a game handle messages without saving each one; the other games' checks still pass
- [x] 2.2 `DotsChaseRoom`: inputs in, positions out; nobody moves when someone is away

### 3. Screen

- [x] 3.1 Draw the map, both shapes and the mini-map; the view follows your shape
- [x] 3.2 Keyboard and touch controls
- [x] 3.3 Own shape at once, corrections, smooth other shape
- [x] 3.4 Show delay and size of corrections on screen

### 4. Try it

- [x] 4.1 Browser checks with added delay (0, 100 and 200 ms) and uneven arrival: own response, corrections, smoothness
- [x] 4.2 Deploy at `/dots-chase`, not on the games list
- [ ] 4.3 Marco: desktop against phone, on Wi-Fi and on mobile data
- [x] 4.4 **Stop.** Write down what was measured and felt; go on only when Marco says so

Marco gave the go-ahead for step 2 on 2026-12-15, without notes on how it
felt; 4.3 is covered by 7.4.

Measured 2026-12-15 from a desktop in Brazil: about 25 ms to Cloudflare,
about 150 ms to the room and back, so the distance to the room is most of
the delay. With up to 200 ms added (about 400 in all), own shape still moved at once,
with no corrections; the other was drawn about 100 to 140 ms behind its
newest known place.

## Step 2: the game

### 5. Rounds

- [x] 5.1 Countdown, touch, time, swapped roles, score, next round
- [x] 5.2 Pause and return
- [x] 5.3 Photo finish: the room remembers the last moments; every screen replays them
- [x] 5.4 Two simple computer players and a script to check the balance; tune

### 6. Look and sound

- [x] 6.1 The early console look: digits, colours, touch and win effects, no strong flashing
- [x] 6.2 Beeps made in code, using the shared mute
- [x] 6.3 Start page and a card on the games list

### 7. Verification

- [x] 7.1 Browser checks: a full round both ways, the seam, tampered input, watcher, pause and return, mute
- [x] 7.2 Everything fits 660 x 330 and 568 x 250
- [ ] 7.3 Deploy, then repeat the checks live, with the other games'
- [ ] 7.4 Marco: desktop and phone
- [x] 7.5 Update `docs/roadmap.md`
