## ADDED Requirements

### Requirement: Moving in the Mine
The system SHALL let the player walk with the left thumb and fly while the
right one is held. The heavier the doll, the slower the climb and the more
power flying SHALL take.

#### Scenario: Holding
- **WHEN** the right thumb stays down
- **THEN** the square rises until the thumb lifts, then falls

#### Scenario: Heavier
- **WHEN** the same climb is made at heavy instead of light gravity
- **THEN** it takes longer and leaves less power

### Requirement: Laser and Dynamite
The system SHALL shoot a short laser when the right thumb lands, and leave
dynamite on the ground on a swipe down.

#### Scenario: A bat
- **WHEN** the laser reaches a bat
- **THEN** the bat is gone

#### Scenario: A weak wall
- **WHEN** dynamite blows up beside a weak wall
- **THEN** the whole wall is gone, and the square loses a life if it stayed near

### Requirement: Lives, Lamps and the End
Lava, bats and blasts SHALL cost a life and bring the square back to the
last lamp it passed. A run SHALL end when the dot is found, or when lives
or power run out.

#### Scenario: Touching lava
- **WHEN** the square touches lava with lives left
- **THEN** it is back at the last lamp with full dynamite

#### Scenario: Finding the dot
- **WHEN** the square reaches the lost dot
- **THEN** the run ends and shows how much power was left
