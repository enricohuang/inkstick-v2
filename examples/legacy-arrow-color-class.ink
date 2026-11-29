@startuml
skinparam ArrowColor #bd2922|#294ba7
class "Intake record" as Intake
class "Archive entry" as Archive
Intake --> Archive : file the signed release
@enduml
