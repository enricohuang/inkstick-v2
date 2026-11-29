@startuml
skinparam stereotypePosition bottom
participant "Dispatch clerk" as Desk <<sender>>
participant "Stock register" as Register <<receiver>>

Desk -> Register: Enter the checked count
newpage Receipt recorded
Register --> Desk: Release the shipment receipt
@enduml
