## Why

Players are only "you" and "them". A face makes the other person feel
present, without names to type or moderate.

## What Changes

- Every player gets a random avatar the first time they play. The browser
  remembers it, so it is the same in every match and every later game.
- Both players and anyone watching see the two avatars next to the score.
- Tapping your own avatar swaps it for another random one, at any time.
  Everyone in the match sees the change at once.
- The style is DiceBear's **Critters** (CC0, no credit needed), replacing
  Thumbs. It is already installed and made by our own server.
- A disconnected player's avatar is dimmed, next to the existing text.

**Not in scope:** names, uploads, choosing the style or its parts, avatars
for watchers (they stay a number), and jaime accounts.

## Capabilities

### New Capabilities
- `player-avatars`: having, keeping, changing and showing an avatar, for
  any game here.

### Modified Capabilities
(none)

## Impact

- `server/api/avatar/`: new style, under a new address.
- `rooms/`: a match also stores each seat's avatar.
- `app/`: an avatar component, the score panel, the room connection.
- Matches already running keep working; their players get avatars when
  they next connect.
