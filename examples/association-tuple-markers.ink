@startuml
class Parcel
class Scan
class Review
Parcel -- Scan : recorded by
(Parcel, Scan) 0.(0).( Review : inspection token
@enduml
