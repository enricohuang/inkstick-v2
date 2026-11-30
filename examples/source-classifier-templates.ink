@startuml
class Ledger<Key, Index<Receipt, Day>> {
  +reference: Key
}
class Archive {
  +reference: Key
}
Ledger::reference --> Archive::reference
@enduml
