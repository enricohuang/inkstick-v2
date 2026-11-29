@startuml
participant "Dispatch desk" as Desk
participant "Temporary register" as Register

Desk -> Register: Enter the dispatch count
activate Register
Register --> Desk: Return the receipt
destroy Register
@enduml
