@startuml
skinparam class {
  Attribute {
    FontName Monospaced
  }
  StereotypeFontName Editorial
}
skinparam ClassFontName<<tracked>> Editorial

class "Dispatch card" as Card <<Tracked>> {
  batch: String
  confirm(seal: String)
}
class Seal
Card --> Seal : confirms
@enduml
