# dots-drop Specification

## Purpose
One Dot Drop, the one-player fall at `/dots-drop`: a rocket with little fuel,
ledges, spikes, TNT, and lava coming down behind.

## Requirements

### Requirement: Falling And The Rocket
The system SHALL let the player steer with the left thumb and slow the fall
with the right. Braking and kicking SHALL use fuel, and neither SHALL work
without it.

#### Scenario: Not stopping
- **WHEN** the shape falls on without landing, braking or kicking
- **THEN** it goes faster and faster, until nobody could steer it, and a landing starts it over

#### Scenario: Braking
- **WHEN** the right thumb is held down and there is fuel
- **THEN** the fall slows to a gentle drift and the fuel goes down

#### Scenario: Kick
- **WHEN** the right thumb swipes up with a third of a tank or more
- **THEN** the shape stops falling and rises a little

#### Scenario: Empty
- **WHEN** the tank is empty
- **THEN** the right thumb does nothing until there is fuel again

### Requirement: Refuelling On A Ledge
The system SHALL fill the tank while the shape stands on a ledge.

#### Scenario: Standing
- **WHEN** the shape stands on a ledge with an empty tank
- **THEN** it is full after about two seconds

### Requirement: Fuel Cells
The system SHALL fill half a tank, up to a full one, when the shape touches
a fuel cell.

#### Scenario: Touching a cell
- **WHEN** the shape touches a cell
- **THEN** the cell disappears and the tank fills by half

### Requirement: The End Of A Run
The system SHALL end the run when the shape hits a ledge too fast or the
lava that follows it down reaches it, and SHALL say which and how deep it got.

#### Scenario: Gentle landing
- **WHEN** the shape reaches a ledge slowly enough
- **THEN** it stands there and can run off the edge

#### Scenario: Too fast
- **WHEN** it hits a ledge too fast
- **THEN** the run ends

#### Scenario: Seeing it coming
- **WHEN** the shape is too fast to land
- **THEN** its colour says so

#### Scenario: Lava
- **WHEN** the lava comes into view for the first time
- **THEN** a short message warns not to stop for long

#### Scenario: Again
- **WHEN** the run has ended and the player taps
- **THEN** a new run starts at once

### Requirement: Spikes
The system SHALL have spikes on parts of the walls, never beside an opening.
Touching them SHALL throw the shape off the wall, with steering and rocket
off for a moment.

#### Scenario: Touching spikes
- **WHEN** the shape touches spikes
- **THEN** it tumbles away from the wall, and for a moment afterwards spikes do nothing

### Requirement: TNT
The system SHALL let the player pick up one TNT crate at a time and leave it
on a ledge by swiping down. After 1.5 seconds it SHALL destroy the ledge,
throw and drain the shape if it is near, and stop the lava for 5 seconds.

#### Scenario: A blast
- **WHEN** TNT blows up
- **THEN** its ledge is gone and the lava, now grey, stands still for 5 seconds

#### Scenario: Staying near
- **WHEN** the shape is near the blast
- **THEN** it is thrown away from it and its tank is empty

### Requirement: A Shaft That Gets Harder
The system SHALL bring something new every 250 m, and every row SHALL have
a way through.

#### Scenario: A new zone
- **WHEN** the shape passes a multiple of 250 m
- **THEN** the colours change, and up to 1000 m a new kind of obstacle appears

### Requirement: Best Depth
The system SHALL keep the best depth on the device and draw it as a line
across the shaft.

#### Scenario: Passing the best
- **WHEN** a run goes deeper than the best
- **THEN** that depth is the new best, also after a reload

### Requirement: Upright Phone
The system SHALL be played upright on a phone and ask the player to turn a
phone held sideways.

#### Scenario: Sideways
- **WHEN** the phone is held sideways
- **THEN** a message asks to hold it upright and the run waits
