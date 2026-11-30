@startuml
title Return authorization
node "Returns station" as Station
actor "Returns clerk" as Clerk <<intake>>
boundary "Intake desk" as Desk <<counter>>
control Review as "Review request" <<policy>>
queue "Pending returns" <<buffer>>
Clerk -- Station
Desk --> Review
Review --> "Pending returns"
@enduml
