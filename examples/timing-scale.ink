@startuml
title Bearing test phase
robust "Motor speed" as motor
unit s
scale 5 as 70 pixels
@-5
motor is Idle
@0
motor is Starting
@5
motor is Running
@20
motor is Stopped
@enduml
