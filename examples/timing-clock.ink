@startuml
title Conveyor sampling cycles
clock "Sample clock" as sample with period 4 pulse 1 offset 2
binary "Sensor gate" as gate
concise "Marker position" as marker
manual time-axis
@sample*0 as :start
gate is low
marker is Incoming
@sample*1
gate is high
marker is Captured
@sample*2 as :read
gate is high : Sample recorded
marker is Accepted
@sample*3
gate is low
marker is Clear
@sample*4
@enduml
