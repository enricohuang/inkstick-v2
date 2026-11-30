@startuml
title Balanced shift handoff
skinparam swimlane {
  Width same
}
|receiving| Receiving and quality assurance
start
:Check the cold-chain temperature reading;
|dispatch| Dispatch
:File receipt;
stop
@enduml
