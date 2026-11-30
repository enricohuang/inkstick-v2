@startuml
allowmixing
class Manifest
component Gateway
state Ready
Ready : Hold until sealed
actor Courier
class Manifest implements Gateway
Ready --> Gateway : seal [parcel] / record number
Courier --> Ready : checks status
@enduml
