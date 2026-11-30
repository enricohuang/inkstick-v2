@startuml
class "Search index<Key, Receipt>" as Index
class Ledger<Key, Record>
Index ..> Ledger
skinparam genericDisplay old
@enduml
