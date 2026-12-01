@startuml
class Intake
class Inspection
class Dispatch
Intake -- Inspection
Inspection -- Dispatch
(Intake, Inspection) ..r0Badge : validate seal
(Inspection, Dispatch) ..r(0Manifest : signed report
@enduml
