## ADDED Requirements

### Requirement: Project lifecycle
The system SHALL allow a workspace administrator to create and archive projects while preserving archived project history.

#### Scenario: Create an active project
- **WHEN** a workspace administrator creates a project with valid basic information
- **THEN** the system creates an active project that can receive members and tasks

#### Scenario: Archive a project
- **WHEN** an authorized administrator archives a project
- **THEN** the system makes the project read-only and preserves its schedules, time entries, and reports

### Requirement: Multi-level task hierarchy
The system SHALL support tasks nested under other tasks and MUST prevent hierarchy cycles.

#### Scenario: Create a child task
- **WHEN** an authorized user creates a task beneath an existing project task
- **THEN** the system preserves the parent-child relationship and displays it in the task tree

#### Scenario: Move a task beneath its descendant
- **WHEN** a user attempts to make a task a child of itself or one of its descendants
- **THEN** the system rejects the move and leaves the hierarchy unchanged

### Requirement: Leaf tasks own work facts
The system SHALL allow only leaf tasks to have responsibility, participants, planned effort, daily allocations, dependencies, and time entries.

#### Scenario: Add work facts to a leaf task
- **WHEN** an authorized user assigns participants and planned minutes to a leaf task
- **THEN** the system stores the work facts on that leaf task

#### Scenario: Add work facts to a parent task
- **WHEN** a user attempts to add participants, planned minutes, daily allocations, dependencies, or time entries to a task with children
- **THEN** the system rejects the operation and explains that parent values are derived from descendants

### Requirement: Parent task rollups
The system SHALL derive each parent task's date range, planned minutes, actual minutes, and completion from descendant leaf tasks.

#### Scenario: Aggregate parent dates and minutes
- **WHEN** descendant leaf tasks have plan dates, planned minutes, and time entries
- **THEN** the parent start is the earliest leaf start, the parent end is the latest leaf end, and planned and actual minutes are summed

#### Scenario: Calculate weighted completion
- **WHEN** some estimated leaf tasks are complete and others are not complete
- **THEN** parent completion equals completed active leaf planned minutes divided by all active estimated leaf planned minutes

#### Scenario: All leaves are unestimated
- **WHEN** every active descendant leaf task has zero planned minutes
- **THEN** the system reports parent completion as not calculable and flags the unestimated work

#### Scenario: Cancelled leaf task
- **WHEN** a descendant leaf task maps to the cancelled system status
- **THEN** the system excludes its planned minutes from the completion denominator

### Requirement: Safe task removal
The system SHALL prevent accidental orphaning when removing a task that has descendants.

#### Scenario: Remove a parent with descendants
- **WHEN** a user requests removal of a task that has descendants
- **THEN** the system requires an explicit choice to remove the entire subtree or move the descendants before removal

