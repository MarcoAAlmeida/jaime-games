# two-dots-drop Specification

## Purpose
Two Dots Drop, the online race at `/two-dots-drop`: two players in one shaft
who bounce off each other, with spikes, stuns and one lava for both.

## Requirements

### Requirement: A Race Down One Shaft
The system SHALL let two players fall down the same shaft at the same time.
The first to reach 300 m SHALL win the round, and the first to win 3 rounds
the match.

#### Scenario: Reaching the line
- **WHEN** a player reaches 300 m first
- **THEN** that player wins the round and the score shows it

#### Scenario: A new round
- **WHEN** a round has ended, nobody has 3 wins and a player asks for the next
- **THEN** both start side by side in a new shaft after a countdown

### Requirement: One Lava For Both
The system SHALL send lava down the shaft behind both players, at a pace
that doesn't depend on where they are. Whoever it reaches SHALL lose the
round.

#### Scenario: Caught
- **WHEN** the lava reaches one player
- **THEN** the other wins the round

#### Scenario: Far apart
- **WHEN** one player is far ahead of the other
- **THEN** the lava comes down no faster for either

### Requirement: Bounces
The system SHALL throw the players apart when they touch, the same for
both, and SHALL NOT let them bounce again for a moment.

#### Scenario: From the side
- **WHEN** the players touch side against side
- **THEN** both are thrown apart

#### Scenario: On the head
- **WHEN** a player lands on the other
- **THEN** the upper one is thrown up and the lower one down

#### Scenario: A stunned player
- **WHEN** a player bumps one who is stunned
- **THEN** the stunned one slides away and can fall off the ledge

### Requirement: Spikes
The system SHALL have spikes on parts of the walls. Touching them SHALL
throw the player off the wall, tumbling, with steering and rocket off for a
moment.

#### Scenario: Touching spikes
- **WHEN** a player touches spikes
- **THEN** they tumble away from the wall and can't steer, brake or kick until it ends

#### Scenario: Plain wall
- **WHEN** a player touches a wall without spikes
- **THEN** nothing bad happens

### Requirement: Stun
The system SHALL stun a player who hits a ledge too fast: they stay there
for a moment and go on from the same place. After a tumble or a stun,
neither SHALL happen to that player again for a moment, and this SHALL be
visible.

#### Scenario: Too fast
- **WHEN** a player hits a ledge too fast
- **THEN** they can't move or refuel for a moment, then play on

### Requirement: Shared Fuel
The system SHALL give each fuel square to the first player who touches it.

#### Scenario: Taken
- **WHEN** one player touches a fuel square
- **THEN** it fills their tank by half and disappears for both

### Requirement: Finding The Other Player
The system SHALL show in which direction and how far away the other player
is while they are off screen.

#### Scenario: Far ahead
- **WHEN** the other player is below the bottom of the screen
- **THEN** an arrow there points down, with the distance in metres

### Requirement: Fair Movement Online
The system SHALL move a player's own shape without waiting for the server.
The server SHALL decide positions, bounces, fuel and the winner from the
players' input alone.

#### Scenario: A tampered browser
- **WHEN** a browser sends positions, a claimed win, or input faster than real time
- **THEN** it gains nothing

#### Scenario: A lost connection
- **WHEN** a player's connection is lost during a round
- **THEN** the round waits and goes on from the same place when they return
