@startuml
title Interlock handoff
manual time-axis
robust "Gate controller" as gate
robust "Inspection service" as inspect
@0 as :armed
gate is Locked
inspect is Ready
@4 as :request
gate -> inspect@+1.5 : Check reset
gate is Checking
inspect is Checking
gate@:armed <-> @+8 : Reset window
@8 as :ack
inspect -> gate : Confirmed
inspect is Done
gate is Unlocked
gate -> gate : Record unlock
@10
@enduml
