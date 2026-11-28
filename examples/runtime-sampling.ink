@startuml
title Sample four inspection slots
participant Scheduler
participant Inspector
!$options = {"slots": 12}
!$count = 0
!while $count < 4
!$slot = %random(1, %intval($options.slots) + 1)
Scheduler -> Inspector: Inspect slot $slot
!$count = $count + 1
!endwhile
@enduml
