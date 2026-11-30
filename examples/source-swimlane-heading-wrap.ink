@startuml
title Truck dispatch record
skinparam swimlane {
  WrapTitleWidth 105
}
|receiving| Receiving and quality assurance staff
start
partition Source document review {
  :Check the signed invoice;
}
|dispatch| Dispatch and storage team
:File the trip receipt;
stop
@enduml
