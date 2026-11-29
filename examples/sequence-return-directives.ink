@startuml
actor Clerk

Clerk -> Stock ++: Request the approved releases
Stock -> Ledger ++: Read the dispatch register
return Registered release numbers
return Approved release list
@enduml
