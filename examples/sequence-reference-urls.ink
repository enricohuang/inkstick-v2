@startuml
skinparam topurl https://example.org/dispatch/
participant "Loading desk" as Desk
participant "Dispatch register" as Register

ref over Desk, Register [[https://example.org/dispatch/receipt{Receiving procedure}]] : Match the [[https://example.org/dispatch/inventory inventory entry]]
Desk -> Register : Confirm the parcel codes
newpage Filing
ref over Register [[archive]]
  Record the signed receipt.
  Keep a copy with the dispatch register.
end ref
@enduml
