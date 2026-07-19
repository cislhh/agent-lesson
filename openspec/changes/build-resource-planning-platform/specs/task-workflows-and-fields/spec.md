## ADDED Requirements

### Requirement: Project workflow configuration
The system SHALL allow project administrators to create, edit, order, and deactivate project statuses, and each status MUST map to not-started, in-progress, completed, or cancelled.

#### Scenario: Create a custom status
- **WHEN** a project administrator creates a status with a name, order, and system category
- **THEN** the status becomes available in the project's workflow and board

#### Scenario: Deactivate a status in use
- **WHEN** active tasks still use a status that an administrator attempts to deactivate
- **THEN** the system requires those tasks to be migrated before deactivation

### Requirement: Configurable status transitions
The system SHALL allow project administrators to configure directed transitions and MUST reject transitions that are not configured.

#### Scenario: Allowed transition
- **WHEN** an authorized user moves a task through a configured status transition
- **THEN** the system changes the status and records the transition

#### Scenario: Disallowed transition
- **WHEN** a user requests a status transition that is not configured
- **THEN** the server rejects the request and leaves the task unchanged

### Requirement: Board columns represent status
The system SHALL use task statuses as board columns, and moving a card between columns MUST request the corresponding status transition.

#### Scenario: Drag card to an allowed column
- **WHEN** a user drags a task card to a column connected by an allowed transition
- **THEN** the system updates the task status and places the card in the destination column

#### Scenario: Drag card to a disallowed column
- **WHEN** a user drags a task card to a column without an allowed transition
- **THEN** the system restores the card to its original column and explains the rejected transition

### Requirement: Task responsibility and participants
The system SHALL require each leaf task to have at most one responsible member, SHALL allow multiple participants, and MUST require the responsible member to be a participant.

#### Scenario: Assign a responsible participant
- **WHEN** an authorized user selects a responsible member who is included among the task participants
- **THEN** the system accepts the assignment

#### Scenario: Assign a non-participant as responsible
- **WHEN** an authorized user selects a responsible member who is not a task participant
- **THEN** the system rejects the assignment until the member is added as a participant

### Requirement: Project tag dictionary
The system SHALL allow project administrators to manage tag names, colors, order, and active state, while project members MAY assign existing active tags to editable tasks.

#### Scenario: Member assigns an active tag
- **WHEN** a member with task edit permission selects an active project tag
- **THEN** the system associates the tag with the task

#### Scenario: Disabled tag remains historical
- **WHEN** an administrator deactivates a tag already used by tasks
- **THEN** existing associations remain visible and users cannot add the tag to another task

### Requirement: Simplified custom fields
The system SHALL allow project administrators to configure text, number, single-select, multi-select, and date fields, and SHALL allow project members to edit values without editing field definitions.

#### Scenario: Administrator creates a branch field
- **WHEN** a project administrator creates a text field named "开发分支"
- **THEN** project members can enter a branch name on editable tasks

#### Scenario: Member changes field configuration
- **WHEN** a project member attempts to rename, reorder, deactivate, or change options for a custom field
- **THEN** the system rejects the configuration change

#### Scenario: Change type after values exist
- **WHEN** an administrator attempts to change the type of a field that already has task values
- **THEN** the system rejects the type change and requires a replacement field

#### Scenario: Deactivate a populated field
- **WHEN** an administrator deactivates a field with existing values
- **THEN** the system prevents new edits while retaining historical values and activity records

