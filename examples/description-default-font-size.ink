@startuml
skinparam DefaultFontSize -27
title Dispatch desk
node "Routing hub" as Hub <<Checked>>
artifact "Receipt printer" as Printer <<Output>>
Hub --> Printer : sends receipt
note right of Hub : verify cable
@enduml
