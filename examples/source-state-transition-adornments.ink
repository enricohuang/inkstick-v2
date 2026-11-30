@startuml
state Intake
state Checking
state Ready
Intake x-> Checking : triage
Checking ->o Ready : confirm
Intake x-->o Ready : fast path
@enduml
