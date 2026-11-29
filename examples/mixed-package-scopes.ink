@startuml
component "Intake panel" as Intake {
  package Counters {}
}
artifact "Received manifest" as Manifest {
}
package Archive {}
Intake --> Manifest : attach receipt
Manifest --> Archive : sealed copy
@enduml
