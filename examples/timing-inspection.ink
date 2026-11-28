@startuml
title Cooling inspection
robust "Temperature alarm" as alarm
@0
alarm is Ready
@4
alarm is "Threshold: crossed" : Start inspection
note bottom of alarm
  Check the inlet seal.
  Record the pressure.
end note
@12
alarm is Cleared : Resume cooling
@16
@enduml
