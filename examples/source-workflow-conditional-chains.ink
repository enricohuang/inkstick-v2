@startuml
start
if (Intake packet is complete?) then (yes)
  :Record the shipment;
(needs a seal) elseif (Archive has a signed copy?) then (yes)
  :Attach the signed copy;
else (manual review)
  :Send to the intake desk;
endif
stop
@enduml
