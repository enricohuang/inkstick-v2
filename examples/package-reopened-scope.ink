@startuml
class "Intake review" as Review <<service>> {
  + obsoleteCode: String
}
class Audit
Review ..> Audit : retain receipt
package "Updated label" as Review <<Node>> #LightBlue {
  class Ledger
}
note bottom of Review : Existing review identity
@enduml
