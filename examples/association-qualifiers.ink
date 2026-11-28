@startuml
skinparam classAttributeFontName Monospaced

class Depot
class Route
Depot [bay: BayCode] -r-> "0..1" [dispatch window] Route : lookup
@enduml
