@startuml
title Recorded dock handoff
object "Crate 42" as Crate
object "Bay C" as Bay
object "Vehicle 7" as Vehicle
diamond "Dock handoff" as Handoff
Crate -- Handoff
Bay -- Handoff
Vehicle -- Handoff
@enduml
