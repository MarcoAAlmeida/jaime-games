# swipe-controls Specification

## Purpose
How two thumbs steer a game without buttons on the screen: swiping to run,
tapping and swiping up for up to three jumps. Tried out at `/swipes`.

## Requirements

### Requirement: Steering With The Left Thumb
The system SHALL let a player steer by swiping left or right, starting
anywhere on the left half of the screen. Turning round SHALL take the
same short swipe wherever the thumb has moved to.

#### Scenario: Landing anywhere
- **WHEN** a thumb lands anywhere on the left half and swipes right
- **THEN** the character runs right

#### Scenario: Turning round after drifting
- **WHEN** the thumb has slid far to the right and then swipes a little to the left
- **THEN** the character turns and runs left

#### Scenario: Lifting
- **WHEN** the left thumb lifts
- **THEN** the character stops running

#### Scenario: A resting thumb
- **WHEN** a thumb rests on the screen and trembles
- **THEN** the direction does not change

### Requirement: Jumping With The Right Thumb
The system SHALL make a short hop when a thumb taps anywhere on the right
half, starting as the thumb lands, and a high jump when it swipes up.

#### Scenario: A light tap
- **WHEN** the thumb taps
- **THEN** the character makes a short hop at once

#### Scenario: A swipe
- **WHEN** the thumb lands and swipes up
- **THEN** that same jump becomes a high one

#### Scenario: Running and jumping
- **WHEN** one thumb is steering and the other taps or swipes
- **THEN** the character jumps and keeps its direction

### Requirement: Three Jumps
The system SHALL allow one more jump in the air and one off a wall before
landing. The wall jump SHALL push away from the wall.

#### Scenario: Double tap
- **WHEN** the thumb taps twice and the second tap comes in the air
- **THEN** the character jumps again from where it is

#### Scenario: Off a wall
- **WHEN** the character touches a wall in the air and the thumb taps
- **THEN** it jumps up and away from the wall

#### Scenario: No jumps left
- **WHEN** both have been used and the thumb taps far above the ground
- **THEN** nothing happens until the character lands

### Requirement: Nothing Covers The Game
The system SHALL show no control buttons over the map. It SHALL show
lightly where each thumb is and what it is doing, and SHALL explain each
control until the player has used it once.

#### Scenario: First time
- **WHEN** a person opens a game with these controls on a phone
- **THEN** a short hint shows both swipes, and goes away once they have done each

### Requirement: Nothing Gets Stuck
The system SHALL release a thumb's action when its touch ends, is
cancelled by the phone, or the page loses focus.

#### Scenario: An interrupting call
- **WHEN** the phone cancels the touches
- **THEN** the character stops being steered
