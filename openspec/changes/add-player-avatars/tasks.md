## 1. Avatar images

- [ ] 1.1 `/api/avatar/critters/<seed>` with a checked seed; remove `/api/avatar/<seed>`
- [ ] 1.2 Shared seed format and a test for it

## 2. Room

- [ ] 2.1 Take the seed on connect, store it with the seat, send both in the state
- [ ] 2.2 Accept `{ type: 'avatar', seed }` from seated players, also before someone joins and after a round
- [ ] 2.3 Keep matches saved before this change working

## 3. Page

- [ ] 3.1 Make and remember the seed beside the player id
- [ ] 3.2 Avatar component, and avatars in the score panel, dimmed when away
- [ ] 3.3 Tap your own avatar to swap it, with a finger-sized target and a label for screen readers

## 4. Verification

- [ ] 4.1 Local: the existing match checks, plus swap, reload, same avatar in a new match, invalid seeds, a match saved before the change
- [ ] 4.2 The score panel fits 660 x 330 and 568 x 250
- [ ] 4.3 Deploy; confirm the live build id, then repeat 4.1 live
- [ ] 4.4 Marco: desktop and phone
- [ ] 4.5 Update the Avatars section of `AGENTS.md`
