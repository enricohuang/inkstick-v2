@startuml
title Inventory handoff
legend top right
Solid lines show requests.
Dashed lines show replies.
end legend
caption: Figure 1. The inventory handoff.
Clerk -> Warehouse: Request current count
Warehouse --> Clerk: Confirm available units
@enduml
