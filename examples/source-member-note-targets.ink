@startuml
class Dispatch {
  +reference: Reference
  .. Audit ..
  +audit(code: String)
  +audit(receipt: SignedReceipt)
}
note left of Dispatch::reference
  Copy the dispatch reference onto the label.
end note
note right of Dispatch::"audit(receipt: SignedReceipt)"
  Store the signed copy beside the log entry.
end note
@enduml
