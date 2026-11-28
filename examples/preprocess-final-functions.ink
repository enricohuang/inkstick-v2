!final function $dispatch($item) !return "Review " + $item
!function $dispatch($item, $queue) !return "Route " + $item + " to " + $queue
!if %function_exists("$dispatch")
Intake -> Desk : $dispatch("receipt")
Intake -> Desk : $dispatch("parcel", "returns")
!endif
