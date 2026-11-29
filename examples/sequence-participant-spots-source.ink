@startuml
skinparam stereotypePosition bottom
actor "Dispatch clerk" as Desk <<(D,#F2C573)>>
participant "Stock register" as Register <<(R,#ADD1B2) warehouse receiver>>

Desk -> Register: Enter the checked count
newpage Receipt recorded
Register --> Desk: Release the shipment receipt
@enduml
