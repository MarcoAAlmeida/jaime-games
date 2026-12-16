# game-sounds Specification

## Purpose
Short sounds that games can share: when they play, and how they are muted.

## Requirements

### Requirement: Sound Can Be Turned Off
The system SHALL show a mute button in every game with sound and SHALL
remember the choice in that browser for every game.

#### Scenario: Muting
- **WHEN** a person mutes a game
- **THEN** it goes silent at once, and stays so in later matches and games

### Requirement: Sound Is Never Needed
The system SHALL show on screen everything a sound tells, and SHALL keep
the game working when the browser refuses to play sound.

#### Scenario: A silent phone
- **WHEN** a phone is on silent or the browser blocks sound
- **THEN** the person can still follow every shot, hit and result

### Requirement: Sounds Belong To What Just Happened
The system SHALL play sounds only for events seen live, not for those
that happened before the person arrived or while they were away.

#### Scenario: Returning to a match
- **WHEN** a person reconnects after several shots
- **THEN** they see the result without hearing all of them at once
