@startuml
actor "Dispatch clerk" as Desk <<sender>> order 10
participant "Stock register" as Register <<warehouse records>> <<receiver>> order 20

Desk -> Register: Enter the checked count
Register --> Desk: Release the shipment receipt
@enduml
