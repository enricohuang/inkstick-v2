@startuml(id=inventory) stock
page 2x1
class Parcel
@enduml

@startuml(id=handoff) route
actor "Desk clerk" as Clerk
participant "Parcel locker" as Locker
Clerk -> Locker: [[#submit Submit ticket]]
newpage Collect the parcel
Locker --> Clerk: [[#collect Open handoff guide]]
@enduml
