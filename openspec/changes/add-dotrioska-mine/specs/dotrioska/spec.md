## ADDED Requirements

### Requirement: Moving in the Mine
The system SHALL let the left thumb walk with a swipe, and fly by resting
where it landed or pushing up, until it slides down or lifts. Flying SHALL
use fuel, which fills up while standing. The heavier the doll, the slower
the climb and the more fuel it SHALL take.

#### Scenario: Holding
- **WHEN** the left thumb lands and rests
- **THEN** the square rises until the thumb slides down or lifts, or the fuel is gone

#### Scenario: A hard landing
- **WHEN** the square lands too fast
- **THEN** it can't move for a moment, or loses a life if it was much too fast

#### Scenario: Heavier
- **WHEN** the same climb is made at heavy instead of light gravity
- **THEN** it takes longer and leaves less fuel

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
last lamp it touched. A run SHALL end when the big shaft is reached, or
when the lives run out.

#### Scenario: Touching lava
- **WHEN** the square touches lava with lives left
- **THEN** it is back at the last lamp with full dynamite

#### Scenario: The big shaft
- **WHEN** the square drops into the big shaft
- **THEN** the run ends and offers the next, heavier doll

### Requirement: Keys, Doors and Bars
The system SHALL keep each door shut until its key was found. Bars SHALL
show what is behind them without letting the square through.

#### Scenario: A locked door
- **WHEN** the square stands at a door without its key
- **THEN** the door stays shut and the game says which key it needs

#### Scenario: The yellow key
- **WHEN** the square takes the yellow key
- **THEN** the yellow bars open, a short way back to the yellow door
