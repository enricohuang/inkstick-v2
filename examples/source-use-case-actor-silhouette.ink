@startuml
skinparam actorStyle awesome
actor "Library borrower" as Borrower
usecase "Reserve an impact driver" as Reservation
usecase "Collect from the tool desk" as Collection
Borrower --> Reservation
Borrower --> Collection
@enduml
