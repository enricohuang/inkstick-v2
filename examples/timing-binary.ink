@startuml
title Cabinet switch readings
binary "Door input" as door
binary "Alarm relay" as relay
door is low
@0
relay is 0
@3
door is 1
@+2
relay is high : Relay engaged
note bottom of relay : Indicator should now be lit
@8
door is low
@9
relay is low
@12
@enduml
