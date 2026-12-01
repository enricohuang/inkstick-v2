@startuml
participant Weighbridge
participant Customs
par2 Manual check
Weighbridge -> Customs : Send the gross weight
else Automated check
Customs --> Weighbridge : Return the declared weight
end group
Weighbridge -> Customs : Record the cleared shipment
@enduml
