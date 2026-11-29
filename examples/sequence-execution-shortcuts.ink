@startuml
actor Clerk

Clerk -> Register ++: Reserve a release entry
Register -> Review --++: Transfer review responsibility
Review --> Clerk --: Confirm the reviewed release
@enduml
