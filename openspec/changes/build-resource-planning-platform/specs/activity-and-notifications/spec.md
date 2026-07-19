## ADDED Requirements

### Requirement: Auditable critical changes
The system SHALL record the actor, time, entity, action, and relevant before-and-after values for critical task, plan, workflow, custom-field, time-entry, membership, and proposal changes.

#### Scenario: Task plan changes
- **WHEN** an authorized user changes a task's dates, participants, planned minutes, daily allocations, or status
- **THEN** the system creates an activity record describing the changed fields and responsible user

#### Scenario: Historical configuration is disabled
- **WHEN** a status, tag, custom field, member, or project is deactivated or archived
- **THEN** the system records the action and preserves prior entity references

### Requirement: Actionable notifications
The system SHALL notify affected users about task assignment, material plan changes, overload, deadline risk, and schedule proposal application results.

#### Scenario: Member receives task assignment
- **WHEN** a user becomes responsible for or participates in a task
- **THEN** the system creates a notification linking to the task

#### Scenario: Plan change creates overload
- **WHEN** a saved manual plan causes a member overload
- **THEN** the system notifies the affected member and relevant project administrator with the date and overload minutes

#### Scenario: Proposal is applied
- **WHEN** a project administrator applies a scheduling proposal
- **THEN** the system notifies affected members about changed task dates or allocations

### Requirement: Consistent task search and filters
The system SHALL support filtering by project, title, responsible member, participant, status, priority, tag, and supported custom-field values with consistent semantics across task tree, board, Gantt, and list views.

#### Scenario: Apply one filter across views
- **WHEN** a user filters a project to a participant and status and switches between supported views
- **THEN** every view shows the same matching task set subject to its hierarchy presentation

#### Scenario: Save a personal filter
- **WHEN** a user saves a valid filter configuration
- **THEN** the system makes it available to that user without changing other users' filters

### Requirement: Personal work view
The system SHALL provide each member with a cross-project view of accessible assigned tasks, daily plan, priority, status, and time-entry actions.

#### Scenario: Member opens today's work
- **WHEN** a member opens the personal work view for a date
- **THEN** the system displays their accessible tasks and planned allocations for that date across projects

### Requirement: Workspace overview
The system SHALL provide authorized users with project health, overdue work, unestimated work, and resource-risk summaries derived from source facts.

#### Scenario: Administrator opens workspace overview
- **WHEN** a workspace administrator opens the overview
- **THEN** the system displays summaries for accessible active projects and links each risk to its source tasks or members

### Requirement: Safe notification content
Notifications MUST contain only the summary needed to identify an event and SHALL link to the authorized entity for full detail.

#### Scenario: User lacks access after notification creation
- **WHEN** a user opens a notification after losing access to the linked project
- **THEN** the system denies entity access and does not reveal protected detail from the notification payload

