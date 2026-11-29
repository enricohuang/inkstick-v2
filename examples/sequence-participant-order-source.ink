@startuml
participant "Dispatch desk" as Desk order 30
participant "Archive desk" as Archive order 20
participant "Stock register" as Register order 10

Desk -> Register: Verify the dispatch count
Register --> Desk: Return the checked receipt
@enduml
