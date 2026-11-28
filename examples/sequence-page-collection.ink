@startuml(id=interaction) pickup
title Begin pickup
actor "Desk clerk" as Clerk
participant "Parcel locker" as Locker
Clerk -> Locker: submit ticket
newpage Collect package
Locker --> Clerk: show compartment
@enduml

@startuml(id=structure) records
class "Parcel record" as Parcel
class "Collection receipt" as Receipt
Parcel -- Receipt : confirms
@enduml
