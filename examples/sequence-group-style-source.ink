@startuml
<style>
sequenceDiagram {
  group {
    BackgroundColor LightBlue
    LineColor Navy
    RoundCorner 18
    Shadowing 6
    FontColor DarkGreen
    FontSize 18
  }
  groupHeader {
    BackgroundColor Ivory
    FontColor Purple
    FontSize 21
  }
}
</style>

participant "Pickup desk" as Desk
participant "Parcel locker" as Locker
group Parcel pickup [Signed receipt]
  Desk -> Locker: Verify the parcel code
end
alt locker available
  Desk -> Locker: Open the compartment
else manual release
  Locker -> Desk: Request staff approval
end
@enduml
