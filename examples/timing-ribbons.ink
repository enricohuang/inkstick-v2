@startuml
title Command queue handoff
concise "Command bus" as bus
rectangle "Receiver phase" as receiver
bus is Listening
@0
bus is "Open valve"
receiver is Ready
@4
bus is {-}
receiver is Running
note bottom of receiver : Check conversion
@6
bus is {hidden}
@8
bus is "Close valve"
bus -> receiver : Close request
@12
receiver is Finished
@enduml
