@startuml
!pragma teoz true
participant Desk
participant Tray
autonumber 7
group Receipt review
  Desk -> Tray: Request signed receipt
  else Store the signed copy
  Tray --> Desk: Confirm the signature
  else
  Desk -> Tray: Record approval
end
@enduml
