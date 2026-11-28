@startuml
!$schedule = {"dock":{"lane":"West","shift":"Morning"},"status":"Draft"}
!$adjustment = {"dock":{"shift":"Evening"}}
!$amended = %json_set($schedule, $adjustment)
!$replace = %json_merge($schedule, $adjustment)
Dispatcher -> Locker: Draft uses $schedule.dock.lane at $schedule.dock.shift
Locker --> Dispatcher: Patch keeps $amended.dock.lane and changes to $amended.dock.shift
Dispatcher -> Locker: Merge keeps %size($replace.dock) field in dock
@enduml
