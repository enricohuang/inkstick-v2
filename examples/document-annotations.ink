@startuml
left header
Warehouse operations
Unloading desk
end header
title
Incoming stock
Verification workflow
end title
legend top right
Solid lines show ownership.
end legend
class Manifest
class Container
Manifest *-- Container : lists
Caption: Figure 1. A manifest identifies each container.
right footer: Printed for review
@enduml
