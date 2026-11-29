@startuml
action "Collect the receipt" as Intake
process "Check the signature" as Audit
hexagon "Approved handoff" as Handoff
node "Dispatch archive" as Archive {
  node "Receipt register" as Register <<executionEnvironment>>
}
Intake -right-> Audit : compare the signature
Audit -right-> Handoff : mark as approved
Handoff -right-> Archive : file the verified record
@enduml
