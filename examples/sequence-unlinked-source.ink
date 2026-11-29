@startuml
hide unlinked
participant "Dispatch desk" as Desk
participant "Archive desk" as Archive
participant "Stock register" as Register

Desk -> Register: Check the parcel receipt
newpage Dispatch confirmed
Register --> Desk: Store the checked receipt
@enduml
