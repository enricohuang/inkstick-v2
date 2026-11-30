@startuml
state Station {
  state Closed
  state Opening
  Closed --> Opening : unlock
  --
  state Standby
  state Lit
  Standby --> Lit : request
}
Station.Opening --> Station.Lit : opened
@enduml
