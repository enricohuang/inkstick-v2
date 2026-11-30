@startuml
<style>
sequenceDiagram {
  box {
    RoundCorner 24
    LineColor DarkSlateGray
    LineThickness 2
    LineStyle 4-2
    FontColor Purple
    FontSize 20
  }
}
</style>
box "Parcel service" #LightBlue
  participant "Parcel intake" as Desk
  participant "Secure locker" as Locker
end box
participant "Audit archive" as Audit

Desk -> Locker: Check parcel seal
Locker -> Audit: Record pickup
@enduml
