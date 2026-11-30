@startuml dock-confirmation
title Dispatch confirmation
participant Courier
participant Portal
Courier -> Portal: Show parcel 42
Portal --> Courier: Scan the confirmation code\n<qrcode:https://example.org/dispatch/parcel-42>
@enduml
