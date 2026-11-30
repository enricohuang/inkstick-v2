@startuml
!pragma ratio 0.5
class Intake
class Inspection
class Release
Intake --> Inspection : inspect goods
Inspection --> Release : release order
@enduml
