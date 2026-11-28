!unquoted procedure $handoff($desk, $receiver, $label = "Review")
$desk -> $receiver : $label
$receiver --> $desk : Received
!endprocedure
$handoff(Intake, Review, Parcel ready)
