@startuml quote-payload
title Dispatch confirmation
participant "Scan <qrcode:"parcel"=42>" as Portal
Courier -> Portal: Confirm pickup
@enduml
