@startuml
skinparam DefaultFontSize 23
title Inspection timing
manual time-axis
concise "Latch sensor" as Sensor
robust "Inspection desk" as Desk
@0
Sensor is Closed
Desk is Waiting
@4
Sensor is Open
note top of Sensor : verify hinge
Sensor -> Desk : send reading
Sensor@0 <-> @8 : open period
@8
Desk is Recorded
@enduml
