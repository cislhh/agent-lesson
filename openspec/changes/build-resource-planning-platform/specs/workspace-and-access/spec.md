## ADDED Requirements

### Requirement: Authenticated workspace access
The system SHALL require an authenticated user with an active workspace membership before exposing workspace data.

#### Scenario: Active member opens a workspace
- **WHEN** an authenticated user with an active membership opens the workspace
- **THEN** the system grants access according to the membership role

#### Scenario: Non-member attempts access
- **WHEN** an authenticated user without a workspace membership requests workspace data
- **THEN** the system rejects the request without revealing workspace contents

### Requirement: Workspace and project roles
The system SHALL enforce workspace administrator, project administrator, project member, and read-only visitor permissions on the server.

#### Scenario: Project administrator changes project configuration
- **WHEN** a project administrator updates the project's workflow, tags, custom fields, members, or schedule
- **THEN** the system accepts the change and records the responsible user

#### Scenario: Project member changes configuration
- **WHEN** a project member attempts to update administrator-only project configuration
- **THEN** the system rejects the operation with a stable permission error

#### Scenario: Read-only visitor attempts a write
- **WHEN** a read-only visitor submits any project write request
- **THEN** the server rejects the request even if the client manually constructs it

### Requirement: Project-scoped visibility
The system SHALL limit project data to users who have access to the project through workspace or project membership.

#### Scenario: Member views an assigned project
- **WHEN** a project member requests a project to which they belong
- **THEN** the system returns the project, task, schedule, and report data allowed by their role

#### Scenario: Member requests an unrelated project
- **WHEN** a project member requests a project to which they do not belong
- **THEN** the system denies access without exposing project metadata

### Requirement: Work calendar and capacity
The system SHALL calculate each member's effective daily capacity from workspace workdays, public holidays, the member's default capacity, leave, and temporary capacity overrides.

#### Scenario: Normal workday
- **WHEN** a member has an eight-hour default capacity and no override on a workspace workday
- **THEN** the system reports 480 effective capacity minutes for that date

#### Scenario: Leave overrides normal capacity
- **WHEN** an active member has approved full-day leave on a normal workday
- **THEN** the system reports zero effective capacity minutes for that date

#### Scenario: Temporary capacity overrides default
- **WHEN** an administrator configures a member-specific capacity for a date
- **THEN** the configured capacity replaces the default capacity for that date

### Requirement: Membership deactivation preserves history
The system SHALL immediately revoke a deactivated member's access while preserving their historical tasks, allocations, time entries, and activity records.

#### Scenario: Administrator deactivates a member
- **WHEN** a workspace administrator deactivates a member
- **THEN** the member can no longer access the workspace and historical records remain queryable by authorized users

