@startuml
start
fork
  :Count the loaded parcels;
fork again
  :Review the signed receipts;
end fork
:Release the shipment;
stop
@enduml
