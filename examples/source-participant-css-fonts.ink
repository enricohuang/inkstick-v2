@startuml
title Manifest approval
<style>
sequenceDiagram {
  participant {
    FontName Courier
    FontSize 22
    FontColor #28546d
    .priority {
      FontColor #8e3a60
    }
    .review {
      FontColor #386849
    }
  }
}
</style>
participant "Loading desk" as Desk <<Priority>> <<review>>
participant "Review board" as Board
Desk -> Board : Check manifest
@enduml
