@startuml
title Cold storage monitor
robust "Compressor" as cooling
robust "Door contact" as door
cooling has Idle, Running, Paused
door has Closed, Open
cooling is Idle
door is Closed
@-2.5
cooling is Running
@0
door is Open
@3
door is Closed
cooling is Paused
@8
cooling is Running
@enduml
