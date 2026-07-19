## ADDED Requirements

### Requirement: Manual time entries
The system SHALL allow task participants to manually record actual work on leaf tasks using a work date, positive integer minutes, and an optional note.

#### Scenario: Participant records time
- **WHEN** a participant submits a valid work date and positive integer minutes for a leaf task
- **THEN** the system creates a time entry attributed to that participant and task

#### Scenario: Submit time for a parent task
- **WHEN** a user attempts to record time directly on a parent task
- **THEN** the system rejects the entry and explains that actual time is recorded on leaves

#### Scenario: Submit invalid minutes
- **WHEN** a time entry contains zero, negative, fractional, or non-numeric minutes
- **THEN** the system rejects the entry with a validation error

### Requirement: Time entry permissions and audit
The system SHALL allow members to modify or delete their own time entries and SHALL allow project administrators to correct project entries, with every change recorded.

#### Scenario: Member edits own entry
- **WHEN** a member updates their own valid time entry
- **THEN** the system saves the new values and records the previous values and responsible user

#### Scenario: Member edits another member's entry
- **WHEN** a project member attempts to edit another member's time entry
- **THEN** the system rejects the request

#### Scenario: Administrator corrects an entry
- **WHEN** a project administrator corrects a project time entry
- **THEN** the system accepts the correction and records an audit event

### Requirement: Actual time rollups
The system SHALL derive actual minutes for tasks, parent tasks, projects, members, and date ranges from time entries.

#### Scenario: Parent actual time
- **WHEN** descendant leaf tasks contain time entries
- **THEN** the parent task actual minutes equal the sum of those descendant entries

#### Scenario: Delete a time entry
- **WHEN** an authorized user deletes a time entry
- **THEN** all affected actual-time aggregates update while the deletion remains visible in activity history

### Requirement: Planned versus actual reporting
The system SHALL provide project and workspace reports comparing planned minutes with actual minutes by task, member, project, and date range.

#### Scenario: Project administrator reviews variance
- **WHEN** a project administrator opens a report for a selected date range
- **THEN** the system displays planned minutes, actual minutes, and variance for the visible tasks and members

#### Scenario: Cross-project member report
- **WHEN** an authorized workspace user selects a member and date range
- **THEN** the system reports that member's planned and actual minutes across accessible projects

### Requirement: No running timer in the first release
The first release MUST record time only through explicit manual entries and MUST NOT create background running timers.

#### Scenario: Member opens time tracking
- **WHEN** a member opens the time tracking interface
- **THEN** the interface provides manual entry and edit controls without start, pause, or stop timer controls

