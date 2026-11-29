@startuml
participant "Dispatch clerk" as Desk <<(D,#F2C573)>>
participant "Stock register" as Register <<  warehouse receiver  >>

Desk -> Register: Enter the checked count
skinparam guillemet false
@enduml
