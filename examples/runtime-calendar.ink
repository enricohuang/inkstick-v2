@startuml
!$receive = 1710064800
title Service window on %date("EEEE, MMM d", $receive)
participant "Dispatch" as dispatch
participant "Intake" as intake
dispatch -> intake: Scheduled for %date("HH:mm z", $receive, "America/New_York")
intake --> dispatch: Logged at %date("HH:mm z", $receive, "UTC")
@enduml
