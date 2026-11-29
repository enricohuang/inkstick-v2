@startuml
!pragma teoz true
participant Desk
participant Tray
{request} Desk -> Tray: Request authorization
{signed} Tray --> Desk: Return the signed receipt
{request} <-> {signed}: Authorization interval
@enduml
