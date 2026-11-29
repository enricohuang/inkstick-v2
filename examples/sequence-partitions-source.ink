@startuml
!pragma teoz true
participant Desk
participant Tray
participant Archive
autonumber 3
partition Receive the parcel [intake]
  Desk -> Tray: Verify the receipt
  group Receipt audit
    Tray --> Desk: Confirm the signature
  end
end partition
partition Store the receipt
  Desk -> Archive: File the signed copy
end
@enduml
