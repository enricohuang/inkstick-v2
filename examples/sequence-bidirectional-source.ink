@startuml
participant Desk
participant Tray
autonumber 7
Desk <-> Tray: Verify the signed receipt
Tray <<--> Desk: Request the archive key
Desk <-->> Tray: Acknowledge the request
@enduml
