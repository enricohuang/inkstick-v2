@startuml
skinparam SequenceLifelineBackgroundColor #d1ece2
<style>
sequenceDiagram {
  lifeLine {
    LineColor #245b70
    LineStyle 0
  }
  delay {
    LineColor #7a4150
    LineStyle 1-4
    FontColor #264c5a
    FontSize 21
  }
  activationBox {
    LineColor #1b3b4c
  }
}
</style>
participant Desk
participant Tray
Desk -> Tray: Request authorization
activate Tray
... Wait for the signed authorization ...
Tray --> Desk: Confirm the authorization number
deactivate Tray
@enduml
