## ADDED Requirements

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

#### Scenario: A resting thumb
- **WHEN** a thumb rests on the screen and trembles
- **THEN** the direction does not change

### Requirement: Jumping With The Right Thumb
The system SHALL jump when a thumb swipes up anywhere on the right half,
during the swipe and not when it ends. Lifting early SHALL make the jump
lower.

#### Scenario: Running and jumping
- **WHEN** one thumb is steering and the other swipes up
- **THEN** the character jumps and keeps its direction

#### Scenario: Jumping again
- **WHEN** the thumb moves down and swipes up again without lifting
- **THEN** the character jumps again

#### Scenario: A slow drift
- **WHEN** the right thumb moves up slowly
- **THEN** there is no jump

### Requirement: Nothing Covers The Game
The system SHALL show no control buttons over the map. It SHALL show
lightly where each thumb is and what it is doing, and SHALL explain the
controls until the player has run and jumped once.

#### Scenario: First time
- **WHEN** a person opens a game with these controls on a phone
- **THEN** a short hint shows both swipes, and goes away once they have done each

### Requirement: Nothing Gets Stuck
The system SHALL release a thumb's action when its touch ends, is
cancelled by the phone, or the page loses focus.

#### Scenario: An interrupting call
- **WHEN** the phone cancels the touches
- **THEN** the character stops being steered
