@startuml
start
fork
  :Inspect the load seal;
fork again
  :Confirm the signed manifest;
end fork {both records are approved}
:Release the shipment;
stop
@enduml
