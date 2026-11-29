@startuml
title Inventory release
skinparam ParticipantFontName Courier
skinparam ParticipantFontSize 23
skinparam ParticipantFontColor #28546d
skinparam ParticipantStereotypeFontColor #8e3a60
participant "Inventory desk" as Desk <<certified>>
actor "Warehouse lead" as Lead
Desk -> Lead : Review release certificate
Lead --> Desk : Confirm the inventory
@enduml
