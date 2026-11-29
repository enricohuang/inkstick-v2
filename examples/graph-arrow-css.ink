@startuml
<style>
Arrow {
  LineThickness 3
  FontStyle italic
}
classDiagram {
  Arrow {
    LineColor #bd2922|#294ba7
    FontColor #2b6949
    FontSize 17
  }
}
</style>
class "Intake record" as Intake
class "Archive entry" as Archive
Intake --> Archive : file the signed release
@enduml
