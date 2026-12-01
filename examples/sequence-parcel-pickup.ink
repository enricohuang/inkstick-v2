@startuml
title Collect a parcel
theme clean

actor Recipient
boundary "Locker terminal" as Locker
control "Pickup service" as Pickup
database "Parcel register" as Register

autonumber
Recipient -> Locker: Scan pickup code
Locker -> Pickup: Verify code
activate Pickup
Pickup -> Register: Find parcel and code status
Register --> Pickup: Parcel and status

alt Code approved
  Pickup -> Register: Record collection
  Register --> Pickup: Collection recorded
  Pickup --> Locker: Open compartment
  Locker --> Recipient: Collect parcel
else Code expired
  Pickup --> Locker: Request a new code
  Locker --> Recipient: Show retry instructions
end
deactivate Pickup
@enduml
