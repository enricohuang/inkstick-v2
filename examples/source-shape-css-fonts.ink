@startuml
title Dispatch gate
<style>
actor {
  FontName Courier
  FontSize 21
}
queue {
  FontName Courier
  .urgent {
    FontColor #8e3a60
  }
}
</style>
node "Gate station" as Gate
actor "Dispatch guard" as Guard
queue "Ready loads" as Loads <<Urgent>>
Gate -- Guard
Guard -- Loads
@enduml
