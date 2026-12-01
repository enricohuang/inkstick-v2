@startuml
skinparam defaultFontName Monospaced
skinparam tabSize 4
class "Bay\tCargo" as Dispatch {
  Seal\tStatus
  Gate %tab() Slot
}
@enduml
