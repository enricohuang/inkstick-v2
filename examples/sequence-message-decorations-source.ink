@startuml
participant Desk
participant Tray
Desk o-> Tray: Verify the signed receipt
Tray ->x Desk: File the receipt
Desk <->o Tray: Confirm the authorization
@enduml
