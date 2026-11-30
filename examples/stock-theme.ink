@startuml loading
!theme bluegray
title Blue hour loading
Dispatcher -> Driver: Read loading slot
Driver --> Dispatcher: $success("Slot confirmed")
@enduml
