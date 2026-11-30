@startuml
class Dispatch {
  +reference: Reference
  +release()
  .. Tracking ..
  -receipt: Receipt
  == Audit ==
  +reviews(): Review
  __ Notes __
  Store a copy for reconciliation
  -- Archive --
  +archive()
}
Dispatch : +recover()
@enduml
