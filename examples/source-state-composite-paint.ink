@startuml
state Packing #line.dotted;line:navy {
  state Ready
  state Reviewed
  Ready --> Reviewed : approve
}
state Stored ##[bold]teal
Packing --> Stored : dispatch
@enduml
