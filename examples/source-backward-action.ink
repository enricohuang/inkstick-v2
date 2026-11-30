@startuml
title Reconcile pending shipment records
start
repeat
  :Check dispatch;
  backward:Record the first retry;
  :Set aside a copy;
  backward:Replace the retry record;
repeat while (Shipment pending?) is (again) not (release) -[#Navy,dashed]-> Retry after review;
:Release the shipment;
stop
@enduml
