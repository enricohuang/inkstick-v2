@startuml
participant Desk
participant Locker
[-> Desk: Scan the pickup code
Desk -> Locker: Open the assigned compartment
Desk <--]: Locker status arrived
Desk -->>?: Notify the courier
<- Locker: Send the pickup receipt
@enduml
