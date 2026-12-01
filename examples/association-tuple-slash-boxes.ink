@startuml
class Intake
class Inspection
class Dispatch
Intake -- Inspection
Inspection -- Dispatch
(Intake, Inspection) .. "/trail-" : audit stamp
(Inspection, Dispatch) .. /handoff- Record : record receipt
@enduml
