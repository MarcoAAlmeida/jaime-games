# two-drop-tnt Specification

## Purpose
TNT in Two Dots Drop: finding it, leaving it on a ledge, and what the blast does.

## Requirements

### Requirement: Carrying TNT
The system SHALL give a TNT crate to the first player who touches it. A
player SHALL carry at most one, and both players SHALL see who carries one.

#### Scenario: Already carrying
- **WHEN** a player who carries TNT touches another crate
- **THEN** that crate stays where it is

### Requirement: Leaving TNT
The system SHALL leave the TNT on the ledge its carrier stands on when the
right thumb swipes down.

#### Scenario: On a ledge
- **WHEN** a carrier on a ledge swipes down
- **THEN** the TNT lies there with its fuse burning, and they carry none

#### Scenario: In the air
- **WHEN** a carrier swipes down and doesn't land right after
- **THEN** they keep the TNT

#### Scenario: Kicking again
- **WHEN** a thumb that has kicked moves down to kick again
- **THEN** no TNT is left

### Requirement: The Blast
The system SHALL blow up TNT 1.5 seconds after it was left. The ledge SHALL
be gone for both players. Everyone near, also whoever left it, SHALL be
thrown away from it and lose all their fuel.

#### Scenario: Both near
- **WHEN** it blows up with both players near
- **THEN** both are thrown and both tanks are empty

#### Scenario: Far away
- **WHEN** a player is far from the blast
- **THEN** only the ledge changes for them

#### Scenario: A pause
- **WHEN** a player's connection is lost while a fuse burns
- **THEN** the fuse waits with the round
