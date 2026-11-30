@startuml
title Live shipment custody
|#fff1bd|blue|receiving| Receiving desk
start
:Read the delivery record;
|security| Security desk
partition Seal inspection {
  :Confirm the numbered seal;
}
|receiving|
:File the transfer receipt;
stop
@enduml
