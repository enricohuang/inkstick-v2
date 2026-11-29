@startuml
object "Pallet label" as Label
object "Carrier manifest" as Manifest
map "Loading checklist" as Checklist {
  first scan *-> Label
  request *--> Manifest
  station => Loading bay 7
}
@enduml
