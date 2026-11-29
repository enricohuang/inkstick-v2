@startuml
actor Loader

create "Warehouse card" as Card <<submitted>> order 12
Loader -> Card: File the inspection result
create 17 [[guide]]
Card -> 17: Route the approved card
17 --> Loader: Mark it received
@enduml
