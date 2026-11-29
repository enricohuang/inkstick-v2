@startuml
boundary "Dispatch counter" as Desk
control "Inventory check" as Review
entity "Release receipt" as Receipt
database "Inventory store" as Store
collections "Reviewed cards" as Cards
queue "Outbound requests" as Dispatch <<(Q,#D8C9ED) release>>

Desk -> Review: Verify inventory
Review -> Store: Read the checked quantity
Store --> Review: Quantity confirmed
Review -> Cards: Compare the reviewed records
Cards --> Receipt: Record approval

newpage Dispatch ready
Review -> Dispatch: Queue release
Dispatch --> Desk: Release request accepted
@enduml
