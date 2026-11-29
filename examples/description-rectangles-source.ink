@startuml
rectangle "Receiving station" as Station {
  card "Arrival checklist" as Checklist
  agent "Shift clerk" as Clerk
}
frame "Dispatch checks" as Board {
  label "Confirm delivery" as Reminder
}
Station --> Board : shift handoff
Clerk -- Checklist : check fields
@enduml
