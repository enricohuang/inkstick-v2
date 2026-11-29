@startuml
participant "Receiving desk" as Desk
participant "Review tray" as Tray
autonumber 2.4:8
Desk -> Tray : Open the delivery batch
autonumber inc A
Tray --> Desk : Return the batch receipt
autonumber stop
Desk -> Tray : Request an unnumbered inventory note
autonumber inc B
autonumber resume 3
Tray --> Desk : Log the replacement receipt
Desk -> Tray : Close the delivery trace
@enduml
