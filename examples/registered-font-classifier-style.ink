@startuml
<style>
classDiagram {
  class {
    .Tracked {
      FontName Editorial
    }
  }
}
</style>

class "Dispatch card" as Card <<Tracked>><<Audited>> {
  batch: String
  confirm(seal: String)
}
class Seal
Card [batch code] --> Seal : confirms
@enduml
