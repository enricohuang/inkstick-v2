@startuml
class "Receipt ledger" as Ledger
class Scan
Ledger "entry" o-- "records" Scan [[https://example.org/warehouse/retention{Retention policy}]] : retains [[https://example.org/warehouse/help Guide]]
@enduml
