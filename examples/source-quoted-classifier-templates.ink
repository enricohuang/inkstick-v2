@startuml
class "Search index<Key>" as Index
class "Receipt ledger<Key, Pair<Receipt, Day>>" as Ledger
Index ..> Ledger
@enduml
