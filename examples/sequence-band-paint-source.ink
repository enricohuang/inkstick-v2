@startuml
!pragma teoz true
participant Desk
participant Tray
autonumber 7
alt#gold #aliceblue Receipt verified
  Desk -> Tray: File the signed receipt
else #pink Waiting for signature
  Tray --> Desk: Request a signed copy
end
group Next steps
  Desk -> Tray: Store the original
else #lightgreen Custody verified
  Tray --> Desk: Confirm the storage location
end
@enduml
