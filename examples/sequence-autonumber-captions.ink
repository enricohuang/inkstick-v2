@startuml
participant "Receiving desk" as Desk
participant "Review station" as Review
autonumber 12 "<b>[000]"
Desk -> Review : File the dispatch as %autonumber%
note over Review : Signed dispatch receipt %autonumber%
autonumber stop
Review --> Desk : Verify the previously filed receipt %autonumber%
autonumber resume
Desk -> Review : Close the record at %autonumber%
@enduml
