@startuml
participant Desk
participant Records
<style>
sequenceDiagram {
  Arrow {
    LineColor #bd2922|#294ba7
    LineThickness 3
  }
}
</style>
Desk -> Records: Inspect the signed release
Records -[#2a7947]> Desk: File the archived copy
@enduml
