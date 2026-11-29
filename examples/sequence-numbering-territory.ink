@startuml
participant "Receiving desk" as Desk
participant "Review station" as Review
autonumber 1720 "¤ #,##0.00"
Desk -> Review : Open the receipt record
autonumber resume "¤¤ #,##0.00"
Review --> Desk : Return the registered receipt
@enduml
