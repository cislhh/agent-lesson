## ADDED Requirements

### Requirement: Gantt and task tree share hierarchy
The system SHALL display the same task hierarchy and plan dates in the task tree and Gantt view.

#### Scenario: Task hierarchy changes
- **WHEN** an authorized user moves a task to another valid parent
- **THEN** the task tree and Gantt view both reflect the new hierarchy

#### Scenario: Leaf dates change
- **WHEN** an authorized user changes a leaf task's planned dates
- **THEN** the Gantt bar and all affected parent rollups reflect the new dates

### Requirement: Interactive plan dates
The system SHALL allow authorized users to move or resize leaf task plan ranges in the Gantt view and MUST persist valid changes through the task planning module.

#### Scenario: Move an unlocked task
- **WHEN** an authorized user drags an unlocked leaf task to a valid date range
- **THEN** the system updates its dates, recalculates affected allocations or requests redistribution, and refreshes rollups

#### Scenario: Persistence fails after drag
- **WHEN** the server rejects a dragged date change
- **THEN** the client restores the previous bar position and displays the rejection reason

### Requirement: Finish-to-start dependencies
The system SHALL support finish-to-start dependencies between leaf tasks and SHALL treat the predecessor's completion boundary as the earliest start for the successor.

#### Scenario: Create a valid dependency
- **WHEN** an authorized user connects a predecessor leaf task to a successor leaf task without creating a cycle
- **THEN** the system stores and displays the finish-to-start dependency

#### Scenario: Successor starts too early
- **WHEN** a successor is manually planned before its predecessor finishes
- **THEN** the system displays a dependency conflict and identifies both tasks

### Requirement: Dependency cycle prevention
The system MUST reject a dependency that creates a directed cycle and SHALL return the complete conflict chain.

#### Scenario: Direct cycle
- **WHEN** task A already precedes task B and a user attempts to make task B precede task A
- **THEN** the system rejects the dependency and returns A and B as the conflict chain

#### Scenario: Indirect cycle
- **WHEN** a proposed dependency closes a longer dependency path into a cycle
- **THEN** the system rejects it and returns every task in the detected cycle

### Requirement: Locked schedule commitments
The system SHALL allow an authorized user to lock a leaf task's plan dates, and automated scheduling MUST NOT move that task.

#### Scenario: Scheduling includes a locked task
- **WHEN** a scheduling proposal covers a project containing a locked task
- **THEN** the proposal preserves the locked task dates and schedules dependent work around them when possible

#### Scenario: User manually edits a locked task
- **WHEN** an authorized user attempts to drag a locked task
- **THEN** the system requires the task to be explicitly unlocked before changing its dates

### Requirement: Gantt risks and proposal review
The system SHALL distinguish dependency risks, deadline risks, and overload risks without relying on color alone, and SHALL let users review a scheduling proposal by switching between current-plan and suggested-plan modes with one plan position per task row in the active mode.

#### Scenario: Review a scheduling proposal
- **WHEN** a valid scheduling proposal is opened in the Gantt view
- **THEN** the system allows switching between current and suggested positions and provides the change count, date differences, and text or icon explanations without displaying current and proposed task bars together

### Requirement: Gantt target scale
The system SHALL keep the Gantt view usable for a project containing 1,000 tasks by using virtualization or an equivalent bounded-rendering strategy.

#### Scenario: Open a large project
- **WHEN** an authorized user opens the Gantt view for a 1,000-task project
- **THEN** the interface renders only the necessary visible range while preserving scrolling, hierarchy, and interaction
