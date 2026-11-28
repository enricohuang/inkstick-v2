!procedure $updates($status)
$status
Review --> Intake : Logged
!endprocedure
Intake -> Review : Parcel $updates("queued") for this shift
