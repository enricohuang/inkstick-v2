@startuml
skinparam sameClassWidth true
class Gate
interface "Warehouse Storage Ledger" as Ledger
Gate ..|> Ledger
@enduml
