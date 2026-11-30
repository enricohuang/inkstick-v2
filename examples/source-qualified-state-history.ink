@startuml
state Suspended
state Intake {
  state Queued
  state Reviewing
  [H] --> Queued : restore
  Queued --> Reviewing : accept
}
Suspended --> Intake[H] : resume
Intake[H*] --> Suspended : pause
@enduml
