# naval-battle Specification

## Purpose
Naval Battle, a two-player online game: placing a hidden fleet, firing in turns, and what each person may see.

## Requirements

### Requirement: Placing The Fleet
The system SHALL give each player an 8 x 8 sea and four ships, of 4, 3, 3
and 2 squares, starting from a random valid layout. The player SHALL be
able to shuffle, move and turn ships until they confirm. The system SHALL
accept only the right ships, inside the sea and not overlapping.

#### Scenario: Quick start
- **WHEN** a player confirms without changing anything
- **THEN** the random layout is accepted as their fleet

#### Scenario: Moving a ship
- **WHEN** a player moves or turns a ship to where it doesn't fit
- **THEN** the ship returns to where it was

#### Scenario: A fleet that breaks the rules
- **WHEN** the server receives a fleet with wrong, overlapping or outside ships
- **THEN** it is refused and the player is still placing

#### Scenario: Both are ready
- **WHEN** the second player confirms
- **THEN** the round starts and everyone sees whose turn it is

#### Scenario: One is ready
- **WHEN** only one player has confirmed
- **THEN** the other sees that they are ready, and nothing about their ships

### Requirement: Hidden Ships Stay Hidden
The system SHALL NOT send a player's unsunk ships to anyone else while
the round runs, in any form, including to watchers and in data the page
doesn't show.

#### Scenario: Inspecting the data
- **WHEN** a player or watcher reads everything the server sends them
- **THEN** they find nothing about unsunk enemy ships beyond the hits already made

#### Scenario: The round ends
- **WHEN** a round has ended
- **THEN** everyone sees both fleets

### Requirement: Firing
The system SHALL accept a shot only during the round, from the player
whose turn it is, at a square they haven't shot before. A hit SHALL keep
the turn and a miss SHALL pass it. Aiming SHALL NOT fire by itself with a
single tap.

#### Scenario: A hit
- **WHEN** a shot lands on a ship
- **THEN** everyone sees the hit, and the same player shoots again

#### Scenario: A miss
- **WHEN** a shot lands on water
- **THEN** everyone sees the miss, and the turn passes

#### Scenario: Changing your mind
- **WHEN** a player taps one square and then another before firing
- **THEN** only the second is aimed at and nothing has been fired

#### Scenario: A shot that isn't allowed
- **WHEN** a shot arrives out of turn, at a square already shot, outside the sea, or from a watcher
- **THEN** the match does not change

### Requirement: Sinking And Winning
The system SHALL show a ship to everyone once all its squares are hit,
and SHALL end the round when a player's four ships are sunk.

#### Scenario: Sinking a ship
- **WHEN** the last square of a ship is hit
- **THEN** everyone sees which ship sank and where, and the shooter keeps the turn

#### Scenario: The last ship
- **WHEN** a player's last ship sinks
- **THEN** the other player wins, the score changes, and no more shots count

### Requirement: Another Round
The system SHALL let either player start another round once one has ended.
Both place their ships again, the score is kept, and the player who
shoots first SHALL alternate.

#### Scenario: Playing again
- **WHEN** a player chooses to play again
- **THEN** both are placing new fleets, and the other player will shoot first this time

### Requirement: Coming Back
The system SHALL return a player to the round as it stands, with their own
fleet and every shot so far.

#### Scenario: A locked phone during the round
- **WHEN** a player's phone returns after the enemy has fired
- **THEN** they see their fleet with the new hits and whose turn it is
