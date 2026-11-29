@startuml
title Cold storage handoff
actor "Shift lead" as Lead
participant "Loading\nstation" as Station <<cold-chain>>
database "Temperature log" as Log
Lead -> Station : Confirm load
Station -> Log : Record departure
Log --> Lead : Send confirmation
skinparam sequence {
  Participant underline
}
@enduml
