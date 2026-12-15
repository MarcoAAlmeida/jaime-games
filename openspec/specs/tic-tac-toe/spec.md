# tic-tac-toe Specification

## Purpose
The rules of online Tic-Tac-Toe: moves the server decides, how a round ends,
playing again, and the score.

## Requirements

### Requirement: The Server Decides Every Move
The system SHALL accept a move only when both seats are taken, the round
is running, it is that player's turn and the cell is empty. Any other
move SHALL leave the match unchanged.

#### Scenario: A valid move
- **WHEN** the player whose turn it is picks an empty cell
- **THEN** everyone sees their mark there and the turn passes

#### Scenario: Out of turn
- **WHEN** a player picks a cell during the opponent's turn
- **THEN** the match does not change

#### Scenario: A taken cell
- **WHEN** a player picks a cell that has a mark
- **THEN** the match does not change

#### Scenario: Waiting for an opponent
- **WHEN** a player picks a cell before anyone has joined
- **THEN** the match does not change

### Requirement: A Round Ends
The system SHALL end a round when a player has three marks in a row,
column or diagonal, or when the board is full.

#### Scenario: A win
- **WHEN** a player completes a line
- **THEN** everyone sees who won and which line, and no more moves count

#### Scenario: A draw
- **WHEN** the ninth mark completes no line
- **THEN** everyone sees a draw

### Requirement: Playing Again
The system SHALL let either player start the next round once a round has
ended. The player who starts SHALL alternate between rounds, and the
score SHALL be kept for the life of the match.

#### Scenario: Next round
- **WHEN** a player chooses to play again after a round has ended
- **THEN** the board clears for everyone, the score stays, and the other player starts

#### Scenario: Both press at once
- **WHEN** both players choose to play again at nearly the same time
- **THEN** exactly one new round starts

### Requirement: It Is Clear Whose Turn It Is
The system SHALL show each person their own mark, or that they are
watching, and whose turn it is, without relying on colour alone.

#### Scenario: Your turn
- **WHEN** the turn passes to a player
- **THEN** their screen says it is their turn, and the opponent's says it is not
