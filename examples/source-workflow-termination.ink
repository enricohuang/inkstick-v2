@startuml
title Quarantined shipment
start
split
  :Flag the damaged parcel;
  detach
split again
  :Release the intact parcel;
end split
:File the inspection report;
stop
@enduml
