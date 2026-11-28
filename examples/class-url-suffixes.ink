@startuml
class "Parcel manifest [[https://example.org/warehouse/help Help]]" as Manifest [[https://example.org/warehouse/manifest{Review manifest}]] {
  revision: Integer
}
class Intake <<Checkpoint>> [[https://example.org/warehouse/intake]]
Manifest --> Intake : prepares
@enduml
