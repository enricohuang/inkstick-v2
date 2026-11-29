@startuml
participant Desk
participant Records
Desk -> Records <<filing>> : Verify the signature on the sealed release
<style>
sequenceDiagram {
  Arrow {
    .filing {
      MaximumWidth 125
    }
  }
}
</style>
Desk -> Records <<FILING>> : Confirm the signature on the second release
Records -> Desk : File the two releases together
@enduml
