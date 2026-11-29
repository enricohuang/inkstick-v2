@startuml
participant Desk
participant Tray
Desk ->(36) Tray: Send the signed receipt
Desk (22)<-- Tray: Receive the authorization
Desk ->(12) Desk: Check the filing mark
@enduml
