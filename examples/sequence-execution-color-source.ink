@startuml
participant "Packing desk" as Desk
participant "Dispatch register" as Register

Desk -> Register: Check the pallet
activate Register #Pink
Register -> Register: Look up the location code
activate Register #DarkSalmon
Register -> Register: Reconcile the delivery count
deactivate Register
Register --> Desk: Release the receipt
deactivate Register
@enduml
