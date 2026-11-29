@startuml
class "Stock register" as Register <<  warehouse receiver  >>
class "Shipment receipt" as Receipt << dispatch record >>
Register --> Receipt : Records the verified count

skinparam guillemet false
@enduml
