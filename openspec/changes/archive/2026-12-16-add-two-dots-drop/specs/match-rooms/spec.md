## RENAMED Requirements

- FROM: `### Requirement: Games Fill A Landscape Screen`
- TO: `### Requirement: Games Fill The Screen`

## MODIFIED Requirements

### Requirement: Games Fill The Screen
The system SHALL show matches in landscape, or upright for a game made for
that. On phones it SHALL ask for full screen and a lock to that direction
when a finger lifts, where the browser allows it, and SHALL cover the match
with a request to turn the phone while it is held the other way. Everything
needed to play and share SHALL fit a phone held the right way without
scrolling, with browser bars showing.

#### Scenario: A phone held upright
- **WHEN** a landscape match is open on a phone held upright
- **THEN** the person is asked to turn it, and stays connected meanwhile

#### Scenario: A phone held sideways
- **WHEN** an upright match is open on a phone held sideways
- **THEN** the person is asked to turn it, and stays connected meanwhile

#### Scenario: No full screen support
- **WHEN** the browser refuses full screen or the lock
- **THEN** the match is still playable with the phone held the right way
