!procedure $dispatch($item, $queue = "Intake")
Intake -> Review : $item received for $queue
Review --> Intake : queued
!endprocedure
!$action = "$dispatch"
%invoke_procedure($action, "Parcel", "Returns")
