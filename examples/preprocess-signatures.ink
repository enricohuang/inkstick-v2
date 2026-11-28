!$defaultDesk = "Review"
!function $handoff($item, $desk = $defaultDesk) !return $item + " to " + $desk
!function $handoff($item, $desk, $priority) !return $handoff($item, $desk) + " (" + $priority + ")"
Intake -> Review : $handoff("Parcel")
Intake -> Review : $handoff($priority="urgent", $desk="Dispatch", $item="Tray")
