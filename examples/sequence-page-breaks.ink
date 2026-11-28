@startuml
title Parcel pickup
actor "Desk clerk" as Clerk
participant "Parcel locker" as Locker
Clerk -> Locker: submit ticket
Locker --> Clerk: accept request
newpage Collect the parcel
Clerk -> Locker: open compartment
Locker --> Clerk: confirm pickup
@enduml
