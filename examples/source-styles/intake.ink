@startuml
title Intake and verification
skin studio
class "Intake record" as Intake
class "Completed review" as Review
Intake --> Review : verifies
@enduml
