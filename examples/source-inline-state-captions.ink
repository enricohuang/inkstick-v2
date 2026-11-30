@startuml
state Ready
state Inspecting
state Filed
Ready --> Inspecting : submit [signed] / open record
Inspecting --> Filed : approve / store record
Inspecting -[dashed,node,norank]-> Ready : request revision
skinparam stateDiagram {
  EdgeLabelStyle node
}
@enduml
