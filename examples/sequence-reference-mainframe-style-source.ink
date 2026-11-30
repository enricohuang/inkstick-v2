@startuml
<style>
sequenceDiagram {
  mainframe {
    BackgroundColor Ivory
    FontSize 23
    FontColor DarkGreen
  }
  reference {
    BackgroundColor LightBlue
    RoundCorner 20
    FontColor Purple
    FontSize 20
  }
  referenceHeader {
    BackgroundColor Ivory
    FontColor Teal
  }
}
</style>

mainframe Parcel handoff record
participant "Pickup desk" as Desk
participant "Parcel locker" as Locker
ref over Desk, Locker: Review the signed handoff
Desk -> Locker: Confirm the parcel code
@enduml
