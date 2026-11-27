actor "Parcel recipient" as Recipient
participant Locker
Recipient -> Locker: request pickup
Locker --> Recipient: release door
