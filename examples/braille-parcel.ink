@startuml
title Parcel check
actor Clerk
participant Desk
Clerk -> Desk : check label 2
Desk --> Clerk : label ready
@enduml
