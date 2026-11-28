@startuml
title Handoff review
actor "Dispatch operator" as Operator
participant "Parcel register" as Register
ref over Operator, Register: Load the parcel from the inventory
Operator -> Register: Record handoff
newpage Confirm the custody transfer
ref over Operator, Register
  Verify item and route identifier
  Approve the storage bay
end ref
Register --> Operator: Receipt confirmed
@enduml
