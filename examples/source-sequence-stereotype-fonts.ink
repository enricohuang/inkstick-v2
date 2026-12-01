@startuml
skinparam sequence {
  stereotype {
    FontName Monospaced
    FontSize 21
  }
}
skinparam SequenceStereotypeFontColor<<desktop>> DarkBlue
participant "Check station" as Check <<Desktop>>
actor Handler <<Staff>>
Check -> Handler : scan parcel
Handler --> Check : confirm pickup
@enduml
