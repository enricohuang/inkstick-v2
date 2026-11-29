@startuml
participant Desk
participant Tray
autonumber 7
Desk -> Tray: Verify the receipt
activate Tray
...
Tray --> Desk: Confirm the signed copy
... Wait for archival approval\lRetain the signed receipt ...
Desk -> Tray: Confirm the filing date
deactivate Tray
@enduml
