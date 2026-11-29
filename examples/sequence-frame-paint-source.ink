@startuml
!pragma teoz true
participant Desk
participant Tray
group#gold #aliceblue Receipt review [intake]
  Desk -> Tray: Verify the signature
end
alt#lightgreen #honeydew Signed copy present
  Tray --> Desk: Accept the receipt
else Copy missing
  Tray --> Desk: Request a signed copy
end
partition#fff8dc #red-blue Verification record
  Desk -> Tray: File the signed copy
end partition
@enduml
