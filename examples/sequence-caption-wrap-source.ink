@startuml
skinparam maxMessageSize 180
<style>
sequenceDiagram {
  Arrow {
    MaximumWidth 128
  }
}
</style>
participant Desk
participant Records
Desk -> Records: Inspect the printed authorization before moving the parcel
Records --> Desk: File the signed release and send the receipt to the clerk
@enduml
