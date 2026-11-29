@startuml
participant "Dispatch desk" as Desk
participant "Stock register" as Register

Desk -> Register: Record the delivery
activate Register
Register -> Register: Verify the pallet identifier
activate Register
note right of Register: Keep the signed receipt
Register -> Register: Record the receiving count
deactivate Register
Register --> Desk: Delivery recorded
deactivate Register
@enduml
