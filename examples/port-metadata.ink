@startuml
component "Intake classifier" as Classifier {
  portin "Incoming parcel" as intake $inbound <<Routing>>
  portout "Dispatch notice" as dispatch $outbound <<Reporting>> #mintcream
}
component Receiver
component Manifest
Receiver --> intake
dispatch --> Manifest
@enduml
