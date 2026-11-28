@startuml
title Startup observations
robust "Gate position" as gate
concise "Command state" as command
binary "Ready sensor" as sensor
gate has Shut, Moving, Open
gate is {Shut,Moving}
@0
gate is Shut
command is Pending
sensor is low
@4
gate is {Moving,Open}
command is {Queued,Sent}
sensor is {low,high}
@10
gate is Open
command is Sent
sensor is high
@14
gate is {Moving,Open}
@enduml
