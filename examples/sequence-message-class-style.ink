@startuml
participant Desk
participant Records
Desk -> Records <<filing>> : Check the first signed release
<style>
sequenceDiagram {
  Arrow {
    .filing {
      LineColor #326b7b
      LineThickness 3
      LineStyle 8-3
      FontColor #9e3e24
      FontStyle italic
      HorizontalAlignment direction
    }
  }
}
</style>
Desk -[#d04105]> Records <<filing>> : Check the second signed release
Records --> Desk <<filing>> : File both copies
@enduml
