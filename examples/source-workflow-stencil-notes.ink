title Shipment signal and timer notes
start
:Receive the request; <<accept-event>>
note left: Check the request contract.
:Persist the receipt; <<save>>
note right: Keep the reference ID.
:Wait for the pickup window; <<time-event>>
note right: Resume at the scheduled time.
stop
