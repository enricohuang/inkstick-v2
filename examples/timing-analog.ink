@startuml
title Chamber temperature check
analog "Measured temperature" between -10 and 30 as sensor
binary "Heater relay" as relay
sensor ticks num on multiple 10
sensor is 150 pixels height
@-2
sensor is -5
relay is low
@4
sensor is 25
relay is high
sensor@1 -> relay@4 : Measured trend
@9
sensor is 12
relay is low
@13
@enduml
