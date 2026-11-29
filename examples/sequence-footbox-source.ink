@startuml
hide footbox
participant "Dispatch desk" as Desk
participant "Stock register" as Register

Desk -> Register: Verify the parcel receipt
newpage Dispatch confirmed
Register --> Desk: Store the checked receipt
@enduml
