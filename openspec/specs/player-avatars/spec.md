# player-avatars Specification

## Purpose
A face for every player, in any game here: given at random, remembered by the
browser, swapped with one tap, and revealing nothing about who holds a seat.

## Requirements

### Requirement: Every Player Has An Avatar
The system SHALL give a person a random avatar the first time they play
and SHALL keep it for later matches and games in the same browser.

#### Scenario: First match
- **WHEN** a person without an avatar takes a seat
- **THEN** they have a random avatar, without being asked anything

#### Scenario: A later match
- **WHEN** the same browser joins another match
- **THEN** the person has the same avatar

### Requirement: Everyone Sees The Players' Avatars
The system SHALL show both players' avatars to everyone in the match,
together with each player's mark. It SHALL stay clear which player is
you and who is disconnected, without relying on the avatar alone.

#### Scenario: Someone joins
- **WHEN** a second player takes their seat
- **THEN** everyone sees that player's avatar beside their mark

#### Scenario: A disconnected player
- **WHEN** a player's connection is gone
- **THEN** their avatar stays, dimmed, and the text still says they are disconnected

### Requirement: Changing Your Avatar
The system SHALL let a player swap their own avatar for another random
one at any time, and SHALL show the new one to everyone in the match. It
SHALL NOT let anyone change another person's avatar.

#### Scenario: Swapping
- **WHEN** a player activates their own avatar
- **THEN** everyone sees the new one, and the board, turn and score are unchanged

#### Scenario: Someone else's avatar
- **WHEN** a watcher, or the other player, tries to change it
- **THEN** it does not change

#### Scenario: An invalid avatar
- **WHEN** the room receives an avatar value that isn't a valid seed
- **THEN** the match does not change

### Requirement: Avatars Reveal Nothing
The system SHALL NOT derive an avatar from what identifies a player, and
SHALL make avatars without sending anything to another service.

#### Scenario: Looking at the data
- **WHEN** someone inspects everything the match sends them
- **THEN** they find avatar seeds, but nothing that would let them take a seat
