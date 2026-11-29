@startuml
title Dispatch port roster

component Desk {
  portout send $active
  portin diagnostics $internal
  portout batch $archive
}

component Board
send --> Board : file receipt
hide $internal
remove batch
@enduml
