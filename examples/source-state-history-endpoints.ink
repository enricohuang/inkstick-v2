@startuml
state Intake {
  state Queued
  state Reviewing
  [H] --> Queued : resume intake
  [H*] --> Reviewing : resume review
  Queued --> Reviewing : accept
}
@enduml
