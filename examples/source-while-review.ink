@startuml
title Inspect arriving shipments
start
while (More packages in the batch?) is (keep scanning)
  :Scan label;
  if (Damaged seal?) then (damaged)
    :Set parcel aside;
    break
  else (intact)
    :Record package;
  endif
endwhile (batch complete)
:Close the batch;
stop
@enduml
