@startuml
actor Clerk
participant Register
participant Review

Clerk -> Register ++ #LightBlue: Reserve a release entry
Register -> Review --++ #LightGreen: Transfer review responsibility
Review --> Clerk --: Confirm the reviewed release
@enduml
