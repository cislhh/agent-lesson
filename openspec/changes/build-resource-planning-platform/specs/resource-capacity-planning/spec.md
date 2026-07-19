## ADDED Requirements

### Requirement: Participant-level planned effort
The system SHALL store planned minutes separately for every participant on a leaf task, and task planned minutes SHALL equal the sum of participant planned minutes.

#### Scenario: Multi-participant task
- **WHEN** a task assigns 720 minutes to one participant and 480 minutes to another
- **THEN** the system reports 1,200 task planned minutes and attributes each share to the correct participant

### Requirement: Automatic daily distribution
The system SHALL distribute each participant's planned minutes across effective workdays within the task date range when an initial plan is created.

#### Scenario: Even distribution across workdays
- **WHEN** a participant has 720 planned minutes across three equal-capacity workdays
- **THEN** the system initially allocates 240 minutes to each workday

#### Scenario: Non-working day in range
- **WHEN** a task range contains a weekend, holiday, or zero-capacity leave day
- **THEN** the system assigns no automatic allocation to that date

### Requirement: Manual daily adjustment
The system SHALL allow authorized users to modify daily allocations while preserving the participant's planned total.

#### Scenario: Redistribute daily effort
- **WHEN** a user changes a three-day allocation from 240/240/240 minutes to 120/360/240 minutes
- **THEN** the system accepts the change because the total remains 720 minutes

#### Scenario: Daily total differs from planned effort
- **WHEN** submitted daily allocations do not equal the participant's planned minutes
- **THEN** the system rejects the update or requires the user to explicitly revise the planned total

### Requirement: Planned effort change handling
The system SHALL require an explicit redistribution choice when planned minutes change after daily allocations exist.

#### Scenario: Recalculate allocations
- **WHEN** a user changes planned minutes and chooses automatic redistribution
- **THEN** the system replaces daily allocations using the effective workdays and new total

#### Scenario: Preserve allocations and handle difference
- **WHEN** a user changes planned minutes and chooses to preserve existing allocations
- **THEN** the system shows the unallocated or excess difference and requires it to be resolved before the plan is valid

### Requirement: Cross-project capacity calculation
The system SHALL calculate a member's remaining daily capacity by subtracting allocations from all active projects from effective daily capacity.

#### Scenario: Member allocated across two projects
- **WHEN** a member with 480 capacity minutes has 360 minutes in one project and 240 minutes in another on the same date
- **THEN** the system reports negative 120 remaining minutes and an overload of 120 minutes

#### Scenario: Capacity available
- **WHEN** a member with 480 capacity minutes has 300 total allocated minutes on a date
- **THEN** the system reports 180 remaining minutes

### Requirement: Manual overload warning
The system SHALL allow an authorized user to save a manually created overload but MUST present and record an explicit warning.

#### Scenario: Save overloaded manual plan
- **WHEN** an authorized user confirms a plan that exceeds a member's capacity
- **THEN** the system saves the plan, records the overload, and displays the affected member and minutes

### Requirement: Resource planning view
The system SHALL provide a workspace-level resource timeline showing members, effective capacity, project allocations, remaining capacity, and overload across projects.

#### Scenario: Project administrator reviews the week
- **WHEN** an authorized user opens the resource planning view for a week
- **THEN** the system displays each visible member's daily project allocations and capacity risks for that period

