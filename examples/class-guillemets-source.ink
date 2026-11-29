@startuml
skinparam {
  guillemet false
}
class Ledger <<ledger>>
class Receiver <<receiver>>
Ledger --> Receiver : Records received quantity
@enduml
