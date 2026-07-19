## ADDED Requirements

### Requirement: Scheduling produces a non-mutating proposal
The system SHALL generate a scheduling proposal from an immutable plan snapshot and MUST NOT change the formal plan during generation.

#### Scenario: Generate a proposal
- **WHEN** a project administrator requests scheduling for a valid scope
- **THEN** the system creates a proposal with a base plan version and leaves all formal task dates and allocations unchanged

### Requirement: Scheduling validates dependency acyclicity
The scheduling engine MUST stop before allocation when the selected task dependency graph contains a cycle.

#### Scenario: Cyclic plan snapshot
- **WHEN** a scheduling request includes a dependency cycle
- **THEN** the system creates no proposal and returns the complete conflict chain

### Requirement: Deterministic feasible scheduling
The system SHALL deterministically allocate unlocked work using dependency order, committed deadlines, priority, effective workdays, participant planned minutes, and remaining capacity.

#### Scenario: Same snapshot scheduled twice
- **WHEN** the engine receives the same plan snapshot and scheduling options twice
- **THEN** it returns the same proposed task dates, daily allocations, and explanations

#### Scenario: Multiple participants work in parallel
- **WHEN** a task has multiple participants with capacity on overlapping dates
- **THEN** the engine MAY allocate their work in parallel and sets the task range to cover all participant allocations

#### Scenario: Locked predecessor
- **WHEN** a locked predecessor delays the earliest feasible start of a successor
- **THEN** the engine preserves the predecessor and proposes the successor after the predecessor boundary

### Requirement: Automated proposals do not create overload
The scheduling engine MUST NOT propose daily allocations above a member's effective remaining capacity.

#### Scenario: Insufficient capacity before deadline
- **WHEN** no capacity-feasible allocation can complete a task before its deadline
- **THEN** the proposal marks the task as unable to schedule instead of creating an overload

### Requirement: Every scheduling result is explainable
The system SHALL provide a human-readable reason for every moved task and every task it cannot schedule.

#### Scenario: Move caused by predecessor delay
- **WHEN** the engine moves a successor because its predecessor finishes later
- **THEN** the proposal identifies the predecessor and dependency as the reason

#### Scenario: Unable due to leave and capacity
- **WHEN** leave and existing allocations leave insufficient capacity
- **THEN** the proposal identifies the affected participant, dates, and capacity shortage

### Requirement: Selective proposal application
The system SHALL allow a project administrator to select individual proposal changes or all changes before applying them.

#### Scenario: Apply selected changes
- **WHEN** an administrator selects a valid subset of proposal changes and confirms application
- **THEN** the system validates and applies exactly that subset together with any required dependent consistency changes

### Requirement: Stale proposal protection and atomic application
The system MUST reject a proposal whose base plan or affected entity versions have changed, and MUST apply a valid selection atomically.

#### Scenario: Plan changes after generation
- **WHEN** a task, dependency, calendar, capacity, or affected allocation changes after proposal generation
- **THEN** the system marks the proposal stale and requires recalculation

#### Scenario: One selected change fails validation
- **WHEN** any selected proposal change fails final validation
- **THEN** the system applies none of the selected changes

#### Scenario: Successful atomic application
- **WHEN** every selected change passes permissions, version, and invariant checks
- **THEN** the system applies all selected changes in one transaction and creates a schedule version containing the before-and-after differences

