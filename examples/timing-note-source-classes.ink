@startuml
<style>
timingDiagram {
  note {
    .review {
      BackgroundColor #f6edd2
      FontColor #534622
    }
  }
}
</style>
concise "Valve condition" as Valve
@0
Valve is Closed
@4
Valve is Open
note top of Valve <<review>> : Confirm the gauge
note bottom of Valve
Operator log
end note
@8
@enduml
