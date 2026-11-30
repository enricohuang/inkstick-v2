@startuml
title Dispatch confirmation
class Dispatch
class Receipt
Dispatch --> Receipt : issues
note top on link #PaleGreen: Verify the original signature.
Receipt ..> Dispatch : records
note bottom on link
  Enter the transaction in the journal.
  Store the matching confirmation number.
end note
@enduml
