@startuml
title Cargo seal review
participant Desk <<inspection>> order -1 #lightblue [
  Seal review desk
  [[https://example.org/seal-guide Seal guide]]
]
participant Gate [

]
Desk -> Gate : Pass the manifest
Gate --> Desk : Sign the receipt
@enduml
