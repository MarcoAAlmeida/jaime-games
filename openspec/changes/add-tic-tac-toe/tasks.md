## 1. Rules

- [x] 1.1 Add Vitest and an `npm test` script
- [x] 1.2 `shared/tic-tac-toe.ts`: state, move, win and draw, next round, score
- [x] 1.3 Tests: every line, draw, each rejected move, alternating starts, a double "again"

## 2. Room

- [x] 2.1 `TicTacToeRoom` in `rooms/`: seats by secret id, watchers, validated messages, saved state, a one-day alarm
- [x] 2.2 Tests for seating: first, second, third person, and a returning player
- [x] 2.3 Send each person the state and their own seat; never send player ids

## 3. Pages

- [x] 3.1 `useRoom`: connection, heartbeat, reconnect on return (from the lab page)
- [x] 3.2 `/tic-tac-toe` (start a match) and `/tic-tac-toe/<match id>` (board, turn, score, play again)
- [x] 3.3 Share popup: QR code, copy, share menu, opening and closing by itself
- [x] 3.4 Phone screen: full screen and landscape on finger lift, the "turn your phone" cover, manifest

## 4. Verification

- [x] 4.1 Local, two browsers: full round, draw, play again, a watcher, reload, reconnect
- [x] 4.2 Board and popup fit 660 x 330 without scrolling
- [ ] 4.3 Deploy; confirm the live build id, then repeat 4.1 live
- [ ] 4.4 Marco: desktop and phone, with the QR code and a locked screen

## 5. Clean up

- [ ] 5.1 Remove `/lab/room` and `LabRoom` (`deleted_classes` migration); deploy
- [ ] 5.2 Update `docs/roadmap.md`, `README.md` and `AGENTS.md`
