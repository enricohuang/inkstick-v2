@startuml
!$count ?= 2
!if $count <= 0
Desk -> Locker: No compartments to check
!else
!$slot = 1
!while $slot <= $count
Desk -> Locker: Check compartment $slot
!$slot = $slot + 1
!endwhile
!endif
@enduml
