@startuml
participant Desk
participant Tray
Desk -\ Tray: Send the authorization
Desk //-- Tray: Request the archive key
Tray --// Desk: Return the signed receipt
@enduml
