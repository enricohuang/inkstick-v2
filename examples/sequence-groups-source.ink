@startuml
participant "Receiving desk" as Desk
participant "Review station" as Review
autonumber 12
group Parcel handoff [Receipt checks]
  Desk -> Review : Record the delivery
  group Signature review [Signed copy]
    Review --> Desk : Return the signed receipt
  end
end
Desk -> Review : Archive the receipt
@enduml
