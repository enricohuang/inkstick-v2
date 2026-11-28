@startuml
!$draft = {"stage":"Intake", "priority":"Normal"}
!$history = %json_add($draft, "stage", "Approved")
!$reopened = %json_remove($history, "stage")
Desk -> Locker: Draft has %size($draft) entries and starts at $draft.stage
Locker --> Desk: History has %size($history) entries and ends at $history.stage
Desk -> Locker: Reopen as $reopened.stage
@enduml
