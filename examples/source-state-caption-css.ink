@startuml
skinparam ArrowFontColor navy
skinparam ArrowFontSize 20
<style>
root {
  FontColor darkgreen
  FontSize 17
}
stateDiagram {
  arrow {
    FontColor maroon
    FontSize 16
    FontStyle italic
  }
}
</style>
state Draft
state Checking
state Filed
Draft -[node]-> Checking : submit
Checking --> Filed : approve
@enduml
