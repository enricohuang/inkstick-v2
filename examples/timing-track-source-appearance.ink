@startuml
concise "Seal check" <<review>> as Check #lemonchiffon
binary "Indicator" as Lamp <<audit>>
clock Sample with period 4 <<sampling>>
@0
Check is Waiting
Lamp is low
@4
Check is Inspecting
Lamp is high
@8
@enduml
