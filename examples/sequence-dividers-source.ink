@startuml
participant Desk
participant Tray
autonumber 7
Desk -> Tray: Verify the receipt
activate Tray
== Record the signature ==
group Archive the receipt
  Tray --> Desk: Confirm the signed copy
  == File by date\nRetain the original ==
  Desk -> Tray: Confirm the storage location
end
deactivate Tray
@enduml
