@startuml
package "Receipt ledger" as Ledger {
  entity "Filed receipt" as Receipt {
    + reference: String
    + validate(): Boolean
  }
}
class Archive
Receipt ..> Archive : forward a verified record
@enduml
