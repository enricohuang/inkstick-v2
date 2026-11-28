@startuml
class Dispatch
json "Request envelope" as Request <<trace>> {
  "region": "north",
  "region": "west",
  "cycle": 1e999,
  "settings": {
    "labels": ["Prep\nDock", true, null]
  }
}
Dispatch --> Request::region : review the dispatch
@enduml
