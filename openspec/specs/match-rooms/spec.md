# match-rooms Specification

## Purpose
What every multiplayer match here shares: a link of its own, two seats that
survive a lost connection, watchers, sharing, and a full landscape screen.

## Requirements

### Requirement: A Match Has Its Own Link
The system SHALL give every match its own URL with a random id. Opening
that URL SHALL be enough to join, with no login.

#### Scenario: Starting a match
- **WHEN** a person starts a new match
- **THEN** they arrive at that match's own URL and hold its first seat

#### Scenario: Joining by link
- **WHEN** a second person opens the match URL while a seat is free
- **THEN** they take that seat and both players see that the match is on

### Requirement: Extra People Watch
The system SHALL let people beyond the two players watch the match live,
and SHALL NOT let them change it.

#### Scenario: A third person opens the link
- **WHEN** both seats are taken and another person opens the match URL
- **THEN** they see the match live, marked as watching, without controls

#### Scenario: A watcher tries to act
- **WHEN** a move arrives from someone without a seat
- **THEN** the match does not change

### Requirement: A Player Keeps Their Seat
The system SHALL return a player to their own seat, with the match as it
stands, when they reconnect from the same browser. It SHALL NOT give a
player's seat to anyone else while the match exists, and SHALL NOT reveal
to others what identifies a player.

#### Scenario: A locked phone
- **WHEN** a player's phone loses its connection and later returns
- **THEN** they are in the same seat and see every move made meanwhile

#### Scenario: Closing and reopening
- **WHEN** a player closes the page and opens the match URL again in the same browser
- **THEN** they are in the same seat

#### Scenario: The opponent is away
- **WHEN** a player's connection is gone
- **THEN** the other player sees that they are disconnected

### Requirement: Matches Expire
The system SHALL keep a match for at least a day after its last activity
and then delete it.

#### Scenario: An old link
- **WHEN** a person opens the link of an expired match
- **THEN** a fresh match starts at that address

### Requirement: Sharing A Match
The system SHALL offer a share popup with a QR code of the match URL, a
way to copy the link and, where the device has one, its share menu. The
QR code SHALL be dark on a light background in every theme and SHALL be
made without sending the link to another service.

#### Scenario: Waiting alone
- **WHEN** a player is in a match whose second seat is still free
- **THEN** the share popup opens by itself

#### Scenario: Someone joins
- **WHEN** the second seat is taken while the popup is open
- **THEN** the popup closes by itself

#### Scenario: Sharing later
- **WHEN** anyone in the match uses the share button
- **THEN** the popup opens, whoever is seated

### Requirement: Games Fill The Screen
The system SHALL show matches in landscape, or upright for a game made for
that. On phones it SHALL ask for full screen and a lock to that direction
when a finger lifts, where the browser allows it, and SHALL cover the match
with a request to turn the phone while it is held the other way. Everything
needed to play and share SHALL fit a phone held the right way without
scrolling, with browser bars showing.

#### Scenario: A phone held upright
- **WHEN** a landscape match is open on a phone held upright
- **THEN** the person is asked to turn it, and stays connected meanwhile

#### Scenario: A phone held sideways
- **WHEN** an upright match is open on a phone held sideways
- **THEN** the person is asked to turn it, and stays connected meanwhile

#### Scenario: No full screen support
- **WHEN** the browser refuses full screen or the lock
- **THEN** the match is still playable with the phone held the right way
