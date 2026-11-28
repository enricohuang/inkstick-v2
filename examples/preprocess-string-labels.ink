@startuml
!$entry = "east/locker-72"
!$separator = %strpos($entry, "/")
!$zone = %upper(%substr($entry, 0, $separator))
!$locker = %substr($entry, $separator + 1)
title Locker handoff in $zone
participant Dispatcher
participant Receiver
Dispatcher -> Receiver: Open %lower($locker)
Receiver --> Dispatcher: Confirm code length %strlen($locker)
@enduml
