@startuml
title Extraction cycle
robust "Valve state" as valve
robust "Transfer pump" as pump
manual time-axis
@1:02:00 as :start
valve is Closed
pump is Idle
@+20
valve is Open
valve@1:02:20 -> pump@1:02:25 : Begin transfer
@1:02:25
pump is Running
pump@1:02:25 <-> @1:03:10 : Transfer period
@1:03:10
pump is Idle : Sample recorded
@+10
valve is Closed
@enduml
