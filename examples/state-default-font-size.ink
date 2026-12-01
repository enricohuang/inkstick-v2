@startuml
skinparam StateDiagramEdgeLabelStyle node
skinparam ArrowFontSize 20
skinparam DefaultFontSize -27
title Transfer route
state Waiting
Waiting : confirm the latch
state Ready
[*] --> Waiting
Waiting --> Ready : proceed
note right of Waiting : hold safely
@enduml
