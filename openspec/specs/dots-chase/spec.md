# dots-chase Specification

## Purpose
Dots Chase, a two-player real-time game: a square has 45 seconds to touch a circle on a wide map that wraps.

## Requirements

### Requirement: Touch To Win
The system SHALL give one player the square, which chases, and the other
the circle, which runs. The square SHALL win the round by touching the
circle. The circle SHALL win if 45 seconds pass without a touch.

#### Scenario: A touch
- **WHEN** the square touches the circle during a round
- **THEN** the round ends at once and everyone sees that the chaser won

#### Scenario: Time runs out
- **WHEN** the time reaches zero without a touch
- **THEN** the round ends and everyone sees that the runner won

### Requirement: Three Controls
The system SHALL need only left, right and jump, from a keyboard or from
on-screen buttons on touch devices. The buttons SHALL work at the same
time and SHALL NOT cover the area where the shapes move.

#### Scenario: Running and jumping on a phone
- **WHEN** a player holds a direction with one thumb and taps jump with the other
- **THEN** the shape jumps while moving

#### Scenario: A finger leaves the screen
- **WHEN** a touch ends, is cancelled, or the page loses focus
- **THEN** that control is released

### Requirement: A Wide Map That Wraps
The system SHALL use a map several screens wide whose two ends are
joined. Each player's view SHALL follow their own shape, and SHALL show
the same amount of the map on every screen.

#### Scenario: Running off the end
- **WHEN** a shape passes one end of the map
- **THEN** it continues from the other end without a jump in the view

#### Scenario: Touching across the ends
- **WHEN** the shapes touch where the two ends meet
- **THEN** it counts as a touch

#### Scenario: Different screens
- **WHEN** one player has a wide phone and the other a desktop
- **THEN** both see the same width of the map

### Requirement: Mini-Map
The system SHALL show the whole map in small, with both players told
apart by shape as well as colour, and the part now on screen.

#### Scenario: The other player is far away
- **WHEN** the other shape is outside the view
- **THEN** the player can still see on the mini-map where it is

### Requirement: Movement Online
The system SHALL move a player's own shape without waiting for the
server, and SHALL show the other shape moving smoothly. The server SHALL
decide positions, touches and time from button presses alone.

#### Scenario: A slow connection
- **WHEN** a player presses a direction on a connection with 200 ms of delay
- **THEN** their own shape starts moving at once

#### Scenario: A tampered browser
- **WHEN** a browser sends positions, a claimed touch, or inputs faster than real time
- **THEN** the shape moves no further or faster than the rules allow

#### Scenario: A watcher tries to play
- **WHEN** input arrives from someone without a seat
- **THEN** nothing moves

### Requirement: Photo Finish
The system SHALL follow every catch with a short slow-motion replay of
the moments before it, ending on a still of the touch. The replay SHALL
use the positions the server judged by, and SHALL be the same for both
players and watchers. Play SHALL NOT pause for a touch the server has not
confirmed.

#### Scenario: A close catch
- **WHEN** the server confirms a touch
- **THEN** everyone sees the same replay, ending with the shapes touching, and then the result

#### Scenario: It only looked like a touch
- **WHEN** the shapes overlap on one player's screen but not on the server
- **THEN** the round continues without a pause

#### Scenario: Skipping
- **WHEN** a player asks for the next round during the replay
- **THEN** the replay ends and the next round begins

### Requirement: Rounds And Roles
The system SHALL begin each round with a short countdown once both
players are present, and SHALL show each player which shape is theirs.
After a round either player SHALL be able to start the next one, with
roles swapped. The score SHALL follow the player.

#### Scenario: The next round
- **WHEN** a player asks for the next round
- **THEN** the former chaser runs, the former runner chases, and the score stays

### Requirement: A Lost Connection Pauses
The system SHALL pause the round while a player is disconnected, and
SHALL continue it with a countdown when they return.

#### Scenario: A locked phone mid-round
- **WHEN** a player's connection is gone during a round
- **THEN** shapes and time stop, and the other player sees why

#### Scenario: Coming back
- **WHEN** that player returns
- **THEN** both see a countdown and the round continues where it stopped
