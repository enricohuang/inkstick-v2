@startuml
actor Clerk
participant Register

Clerk -> Register: Request the pending dispatch cases
Register <- Register: Review case details
Register <-- Register: Confirm review locally
Register --> Clerk: Send the approved cases
@enduml
