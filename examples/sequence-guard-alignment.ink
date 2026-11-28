@startuml
title Transfer intake
participant Operator
participant Depot
alt Reservation is available%right_align()for collection
Operator -> Depot: Confirm now
else Reservation needs review%left_align()after scan
Depot --> Operator: Hold the ticket
end
ref over Operator, Depot: Receipt%right_align()archive
@enduml
