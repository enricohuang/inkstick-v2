@startuml
title Backup pump handoff
manual time-axis
robust "Primary pump" as primary
robust "Backup pump" as backup
@0 as :test
primary is Running
backup is Idle
@+4 as :handoff
primary is Stopping
backup is Priming
@backup
:handoff+1.5 is Running
@primary
:handoff+2 is Idle
@+4 as :stable
@enduml
