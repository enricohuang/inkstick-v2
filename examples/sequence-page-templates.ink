@startuml
title Dispatch review %page% of %lastpage%
left header Parcel operations
right footer Sheet %page% of %lastpage%
participant "Dispatch desk" as Desk
participant "Parcel route" as Route
Desk -> Route: verify origin
newpage Route follow-up %page% of %lastpage%
Route --> Desk: confirm handoff
newpage
Desk -> Route: archive record
@enduml
