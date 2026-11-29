@startuml
participant "Receiving desk" as Desk
participant "Review station" as Review
autonumber 7 "<b>[000]"
Desk -> Review : Open the intake record
autonumber resume "<color:teal><u>000</u>"
Review --> Desk : Return a signed receipt
autonumber resume "<font:monospaced>(000)"
Desk -> Review : Archive the receipt
@enduml
