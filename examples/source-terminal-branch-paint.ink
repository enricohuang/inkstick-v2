@startuml
title Intake release decision
start
if (Seal intact?) then (no)
  -> hold shipment;
  stop
  -[#DarkOrange,dashed;#FireBrick,dotted]->;
else (yes)
  :Release the shipment;
endif
stop
@enduml
