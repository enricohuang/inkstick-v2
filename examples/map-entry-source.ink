@startuml
object "Packing desk" as Desk
map "Pickup ledger" as Ledger {
  intake => Awaiting carrier
  released => Signed handoff
}
map "Carrier batches" as Batches {
  weekend => Reserved van
  priority => Expedited
}
Desk --> Ledger::intake : check in
Ledger::released --> Batches::weekend : assign batch
Desk <-- Batches::priority : confirm
@enduml
